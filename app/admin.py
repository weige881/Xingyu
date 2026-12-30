"""平台管理。只提供分组指标与授权管理，不读取个人对话和画像。"""

import json
from collections import Counter
from typing import Literal

from fastapi import APIRouter, Request
from pydantic import Field

from .agency import dashboard
from .assistant import VERSION as POLICY
from .assistant import list_models, mask
from .core import (
    CATALOG,
    CITIES,
    DATA_VERSION,
    PROVIDERS,
    STRATEGIES,
    VERSION,
    WEIGHTS,
    audit,
    change,
    fail,
    missing,
    now,
    require,
    setting,
    today,
    token,
)
from .gateway import clean, limits, models, online, used
from .identity import capabilities
from .schema import ID, Short, Strict

router = APIRouter(prefix="/api/admin")


class Switch(Strict):
    key: Short
    enabled: bool


class Controls(Strict):
    strategy: Short
    effort: Literal["low", "medium", "high"]
    provider: Literal["auto", "bupt", "glm"]
    model: Short


class Weight(Strict):
    provider: Short
    category: Literal["facts", "opinion", "location"]
    value: int = Field(ge=0, le=100)
    proof: str = Field(min_length=5, max_length=240)


class ReviewWeight(Strict):
    allow: bool


class UserState(Strict):
    active: bool


def settings(c, db):
    return {
        "strategy": setting(c, "strategy", STRATEGIES[0]),
        "effort": setting(c, "effort", db.env.get("BUPT_EFFORT", "low")),
        "provider": setting(c, "provider", db.env.get("XY_PROVIDER", "auto")),
        "model": models(db, c)["bupt"],
    }


def strip_stats(c):
    return [
        dict(row)
        for row in c.execute("""SELECT day,provider,kind,model,status,count(*) calls,
        round(avg(elapsed)) AS ms,sum(input) AS input,sum(output) AS output,sum(units) AS units
        FROM usage WHERE env='online' GROUP BY day,provider,kind,model,status ORDER BY day DESC LIMIT 500""")
    ]


def audit_log(c):
    return [
        {**dict(row), "old": json.loads(row["old"]), "new": json.loads(row["new"])}
        for row in c.execute("""SELECT a.id, at, u.name AS actor, action, target, old, new FROM audit a
               LEFT JOIN users u ON a.actor=u.id ORDER BY a.id DESC LIMIT 100""")
    ]


@router.get("/overview")
def overview(request: Request):
    user = require(request, True)
    db = request.app.state.db
    with db.connect() as c:
        users = [
            dict(r)
            for r in c.execute("SELECT id,name,admin,active,created FROM users ORDER BY created DESC")
        ]
        orgs = [dashboard(row) for row in c.execute("SELECT * FROM orgs ORDER BY changed DESC")]
        stats = [
            dict(r)
            for r in c.execute("""SELECT env,strategy,kind,sum(total) AS total FROM metrics
            WHERE env!='demo' GROUP BY env,strategy,kind""")
        ]
        limits_today = limits(db)
        total = used(c, today())
        budgets = {k: {"used": total.get(k, 0), "limit": v} for k, v in limits_today.items()}
        reqs = [dict(r) for r in c.execute("SELECT * FROM changes ORDER BY created DESC LIMIT 100")]
        counts = Counter(x["city"] for x in CATALOG.values())
        return {
            "release": VERSION,
            "policy": POLICY,
            "today": today(),
            "me": user["id"],
            "users": users,
            "orgs": orgs,
            "metrics": stats,
            "usage": strip_stats(c),
            "controls": settings(c, db),
            "modelFallback": models(db, c)["glm"],
            "autoMemory": setting(c, "autoMemory", True),
            "services": {k: setting(c, "services", {}).get(k, True) for k in PROVIDERS},
            "enabled": capabilities(c, db),
            "budget": budgets,
            "weights": setting(c, "weights", WEIGHTS),
            "requests": reqs,
            "audit": audit_log(c),
            "catalog": {
                "edition": DATA_VERSION,
                "cities": len(CITIES),
                "total": len(CATALOG),
                "coverage": dict(counts),
                "pictures": sum(bool(x.get("photo")) for x in CATALOG.values()),
                "sources": sum(len(x.get("refs", [])) for x in CATALOG.values()),
                "checked": max(p.get("checked", "") for p in CATALOG.values()),
            },
        }


@router.put("/users/{ident}")
def user_state(ident: ID, data: UserState, request: Request):
    actor = require(request, True)["id"]
    db = request.app.state.db
    with db.connect(True) as c:
        user = c.execute("SELECT admin,active FROM users WHERE id=?", (ident,)).fetchone()
        if not user:
            missing()
        if user["admin"] or ident == actor:
            fail("管理员身份由本机操作者维护。", 403)
        c.execute("UPDATE users SET active=? WHERE id=?", (int(data.active), ident))
        audit(
            c,
            actor,
            "user.enable" if data.active else "user.disable",
            ident,
            bool(user["active"]),
            data.active,
        )
    if not data.active:
        with db.guard:
            for sid, item in list(db.sessions.items()):
                if item["uid"] == ident:
                    db.release(sid)
    return {"ok": True}


@router.put("/service")
def toggle(data: Switch, request: Request):
    actor = require(request, True)["id"]
    if data.key not in (*PROVIDERS, "autoMemory"):
        fail("这项开关不存在。")
    with request.app.state.db.connect(True) as c:
        if data.key == "autoMemory":
            old = setting(c, "autoMemory", True)
            change(c, "autoMemory", data.enabled)
        else:
            flags = setting(c, "services", {})
            old = flags.get(data.key, True)
            flags[data.key] = data.enabled
            change(c, "services", flags)
        audit(c, actor, "service.change", data.key, old, data.enabled)
    return {"ok": True}


@router.put("/controls")
async def update_controls(data: Controls, request: Request):
    actor = require(request, True)["id"]
    db = request.app.state.db
    with db.connect() as c:
        before = settings(c, db)
    if data.strategy not in STRATEGIES:
        fail("没有找到这版对话策略。")
    if data.model != before["model"]:
        online(request)
        candidates = await list_models(request.app.state.gateway)
        if not any(x["id"] == data.model and x["output"] >= 680 for x in candidates):
            fail("这款模型不在当前网关的可用对话列表里。")
    after = data.model_dump()
    with db.connect(True) as c:
        if before != settings(c, db):
            fail("配置已有变化，请刷新页面。", 409)
        for key, v in after.items():
            change(c, "primaryModel" if key == "model" else key, v)
        audit(c, actor, "policy.change", POLICY, before, after)
    return {"ok": True}


def adjust(c, actor, target, previous, proposed):
    weights = setting(c, "weights", WEIGHTS)
    provider, category = target.split(".")
    if weights[provider][category] != previous:
        fail("该类别已有其他调整，请刷新后重新核对。", 409)
    # 默认值是模块常量，复制后编辑，防止跨应用实例污染。
    weights = {**weights, provider: {**weights[provider], category: proposed}}
    change(c, "weights", weights)
    audit(c, actor, "weight.change", target, previous, proposed)


@router.post("/weights")
def propose_weight(data: Weight, request: Request):
    author = require(request, True)["id"]
    db = request.app.state.db
    if data.provider not in WEIGHTS or len(data.proof.strip()) < 5:
        fail("请核对信源并给出复核依据。")
    if mask(data.proof) != data.proof or clean(db, data.proof, 240) != data.proof.strip():
        fail("复核依据只能使用公开信息。")
    with db.connect(True) as c:
        original = setting(c, "weights", WEIGHTS)[data.provider][data.category]
        if original == data.value:
            fail("新值与当前值相同。")
        ident = token()
        target = data.provider + "." + data.category
        review = abs(original - data.value) >= 15
        state = "pending" if review else "applied"
        c.execute(
            "INSERT INTO changes VALUES(?,?,?,?,?,?,?,?,?)",
            (
                ident,
                author,
                target,
                str(original),
                str(data.value),
                data.proof,
                state,
                now(),
                None if review else author,
            ),
        )
        audit(c, author, "weight.submit", ident, original, data.value)
        if not review:
            adjust(c, author, target, original, data.value)
    return {"id": ident, "state": state}


@router.post("/weights/{ident}/review")
def review_weight(ident: ID, data: ReviewWeight, request: Request):
    uid = require(request, True)["id"]
    with request.app.state.db.connect(True) as c:
        row = c.execute("SELECT * FROM changes WHERE id=?", (ident,)).fetchone()
        if not row:
            missing()
        if row["author"] == uid:
            fail("重大调权需要另一位平台管理员复核。", 403)
        if row["state"] != "pending":
            fail("这次调权已处理。", 409)
        if data.allow:
            adjust(c, uid, row["category"], int(row["original"]), int(row["proposed"]))
        state = "applied" if data.allow else "rejected"
        c.execute("UPDATE changes SET reviewer=?,state=? WHERE id=?", (uid, state, ident))
        audit(c, uid, "weight.review", ident, "pending", state)
    return {"state": state}


@router.post("/rollback/{ident}")
def rollback(ident: int, request: Request):
    uid = require(request, True)["id"]
    db = request.app.state.db
    with db.connect(True) as c:
        record = c.execute("SELECT * FROM audit WHERE id=?", (ident,)).fetchone()
        if not record:
            missing()
        act, target = record["action"], record["target"]
        if act not in ("policy.change", "weight.change", "service.change"):
            fail("不能自动回退该操作。")
        old, new = json.loads(record["old"]), json.loads(record["new"])
        if c.execute(
            """SELECT 1 FROM audit WHERE id>? AND target=? AND action IN (?,?)""",
            (ident, target, act, act + ".undo"),
        ).fetchone():
            fail("已有更新，请按新版本重新复核。", 409)
        if act == "policy.change":
            if settings(c, db) != new:
                fail("策略已改变。", 409)
            for k, value in old.items():
                change(c, "primaryModel" if k == "model" else k, value)
        elif act == "service.change":
            if target == "autoMemory":
                change(c, target, old)
            else:
                flags = setting(c, "services", {})
                change(c, "services", {**flags, target: old})
        else:
            weights = setting(c, "weights", WEIGHTS)
            provider, category = target.split(".")
            if weights[provider][category] != new:
                fail("信源已经调整。", 409)
            change(c, "weights", {**weights, provider: {**weights[provider], category: old}})
        audit(c, uid, act + ".undo", target, new, old)
    return {"ok": True}
