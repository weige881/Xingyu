"""会话、画像、收藏及主动公开。检查与写操作在同一事务完成。"""

import json

from fastapi import APIRouter, Request

from .core import compact, fail, metric, missing, now, require, session, setting, token
from .schema import (
    ID,
    Library,
    Plan,
    PublicPlan,
    Write,
    check_plan,
    places,
    validate_chat,
    validate_library,
)

router = APIRouter(prefix="/api")


def personal(c, uid):
    library = c.execute("SELECT value FROM collections WHERE uid=?", (uid,)).fetchone()
    return {
        "library": json.loads(library[0]) if library else None,
        "chats": [
            json.loads(row[0])
            for row in c.execute("SELECT data FROM chats WHERE uid=? ORDER BY modified DESC", (uid,))
        ],
        "shares": [
            {"id": row[0], "created": row[1], "value": json.loads(row[2])}
            for row in c.execute(
                "SELECT id,created,value FROM shares WHERE uid=? ORDER BY created DESC", (uid,)
            )
        ],
    }


def conflict():
    fail("另一窗口已经更新了内容。这次没有覆盖，请刷新查看最新版本。", 409)


@router.put("/library")
def save_library(lib: Library, request: Request):
    user = require(request)
    validate_library(lib)
    with request.app.state.db.connect(write=True) as c:
        row = c.execute("SELECT rev,value FROM collections WHERE uid=?", (user["id"],)).fetchone()
        if lib.rev != (row["rev"] if row else 0):
            conflict()
        prior = json.loads(row["value"])["profile"] if row else {}
        if lib.profile.mode == "auto" and not setting(c, "autoMemory", True):
            if prior.get("mode") != "auto" or lib.profile.fields != prior.get("fields"):
                fail("平台暂时关闭自动记忆，请改用候选确认。", 409)
            lib.profile.mode = "confirm"
        if lib.profile.mode == "off" and any(
            not {compact([k, v]) for k, v in getattr(lib.profile, group).items()}.issubset(
                {compact([k, v]) for k, v in prior.get(group, {}).items()}
            )
            for group in ("fields", "pending")
        ):
            fail("记忆关闭时不能录入新的偏好。")
        lib.rev += 1
        c.execute(
            "INSERT OR REPLACE INTO collections(uid,rev,value) VALUES(?,?,?)",
            (user["id"], lib.rev, compact(lib.model_dump())),
        )
    return {"rev": lib.rev}


def transition(old, chat, action):
    prev = old.get("plan")
    new = chat.plan.model_dump() if chat.plan else None
    if not prev:
        if new and (new["version"] != 1 or action != "turn"):
            conflict()
        if action in ("manual", "accept"):
            conflict()
        return
    if not new:
        conflict()
    if action == "accept":
        proposal = old.get("proposal")
        if not proposal or proposal["base"] != prev["version"] or chat.proposal:
            conflict()
        if proposal.get("expires", 0) <= now():
            fail("这份预览已过期，请按最新行程重新预览。", 409)
        expected = {**Plan.model_validate(proposal["plan"]).model_dump(), "version": prev["version"] + 1}
        if expected != new:
            conflict()
    elif action == "manual":
        if new["version"] != prev["version"] + 1 or not new["manual"] or chat.proposal:
            conflict()
    elif Plan.model_validate(prev).model_dump() != new:
        conflict()


@router.put("/chats/{ident}")
def save_chat(ident: ID, body: Write, request: Request):
    item, user = session(request), require(request)
    uid = user["id"]
    chat = body.chat
    if chat.id != ident:
        missing()
    validate_chat(chat)
    with request.app.state.db.connect(write=True) as c:
        record = c.execute("SELECT * FROM chats WHERE id=?", (ident,)).fetchone()
        if record and record["uid"] != uid:
            missing()
        if record and record["last_op"] == body.op:
            return {"rev": record["rev"], "repeated": True}
        if chat.rev != (record["rev"] if record else 0):
            conflict()
        if not record:
            if c.execute("SELECT 1 FROM retired WHERE id=?", (ident,)).fetchone():
                missing()
            if c.execute("SELECT count(*) FROM chats WHERE uid=?", (uid,)).fetchone()[0] >= 80:
                fail("已保存 80 个会话，先清理不用的会话吧。")
        old = json.loads(record["data"]) if record else {}
        transition(old, chat, body.action)
        if chat.proposal:
            prior = old.get("proposal") or {}
            if prior.get("id") == chat.proposal.id:
                chat.proposal.expires = prior.get("expires", 0)
            else:
                chat.proposal.expires = now() + 1800
        if body.action == "feedback":
            # 只按策略和赞踩汇总，不存储行为日志。演示环境不计入反馈。
            if not record or [m["id"] for m in chat.turns] != [m["id"] for m in old["turns"]]:
                conflict()
            for a, b in zip(old["turns"], chat.turns):
                vote, was = b.get("vote", 0), a.get("vote", 0)
                if {**a, "vote": vote} != b and a != b:
                    conflict()
                if vote != was:
                    for n, delta in ((was, -1), (vote, 1)):
                        if n:
                            metric(c, item["mode"], a.get("strategy"), "up" if n == 1 else "down", delta)
        if body.action == "turn" and chat.turns:
            metric(c, item["mode"], chat.turns[-1].get("strategy"), "turn")
        chat.rev += 1
        data = compact(chat.model_dump())
        c.execute(
            """INSERT INTO chats(id,uid,rev,modified,data,last_op) VALUES(?,?,?,?,?,?)
            ON CONFLICT(id) DO UPDATE SET rev=excluded.rev,data=excluded.data,
            modified=excluded.modified,last_op=excluded.last_op""",
            (ident, uid, chat.rev, now(), data, body.op),
        )
    return {"rev": chat.rev}


@router.delete("/chats/{ident}")
def delete_chat(ident: ID, rev: int, request: Request):
    uid = require(request)["id"]
    with request.app.state.db.connect(write=True) as c:
        row = c.execute("SELECT rev FROM chats WHERE id=? AND uid=?", (ident, uid)).fetchone()
        if not row:
            missing()
        if row[0] != rev:
            conflict()
        c.execute("DELETE FROM chats WHERE id=? AND uid=?", (ident, uid))
        c.execute("INSERT INTO retired VALUES(?,?)", (ident, now()))
    return {"ok": True}


@router.post("/shares")
def create_share(plan: PublicPlan, request: Request):
    uid = require(request)["id"]
    check_plan(plan, places([]))
    sid = token(20)
    with request.app.state.db.connect(write=True) as c:
        if c.execute("SELECT count(*) FROM shares WHERE uid=?", (uid,)).fetchone()[0] >= 60:
            fail("已分享 60 条行程，请先撤销不用的链接。")
        c.execute("INSERT INTO shares VALUES(?,?,?,?)", (sid, uid, now(), compact(plan.model_dump())))
    return {"id": sid, "value": plan.model_dump(), "created": now()}


@router.get("/shares/{ident}")
def read_share(ident: ID, request: Request):
    with request.app.state.db.connect() as c:
        row = c.execute(
            "SELECT value FROM shares JOIN users ON uid=users.id WHERE shares.id=? AND active=1", (ident,)
        ).fetchone()
        if not row:
            missing()
        return {"value": json.loads(row[0])}


@router.delete("/shares/{ident}")
def revoke_share(ident: ID, request: Request):
    uid = require(request)["id"]
    with request.app.state.db.connect(write=True) as c:
        if not c.execute("DELETE FROM shares WHERE id=? AND uid=?", (ident, uid)).rowcount:
            missing()
    return {"ok": True}
