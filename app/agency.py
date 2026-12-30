"""地区与专题路由、机构发布流程、逐次确认的代问协议。"""

import json
import re
from typing import Literal
from urllib.parse import urlsplit

from fastapi import APIRouter, Request
from pydantic import Field

from .assistant import mask
from .core import CATALOG, CITIES, audit, compact, fail, missing, now, require, session, today, token
from .gateway import ServiceError, clean, online
from .identity import capabilities
from .schema import ID, PlaceID, Short, Strict

router = APIRouter(prefix="/api")
Topic = Literal["游览建议", "开放预约", "历史文化", "交通接驳", "设施服务", "近期活动"]
SAMPLE_ID = "local_demo"
TEST_QUESTION = "请根据你服务的地区给出一条实际到访建议，并说明信息来源。"


class Apply(Strict):
    name: str = Field(min_length=2, max_length=42)
    city: Short
    district: Short = ""
    proof: str = Field(min_length=5, max_length=220)


class Draft(Strict):
    name: str = Field(min_length=2, max_length=45)
    type: Literal["sample", "external"]
    endpoint: str = Field(max_length=240, default="")
    topics: list[Topic] = Field(min_length=1, max_length=6)
    picks: list[PlaceID] = Field(max_length=6, default_factory=list)
    intro: str = Field(min_length=3, max_length=360)
    guides: dict[PlaceID, str] = Field(default_factory=dict, max_length=6)
    simulation: Literal["ok", "timeout", "empty", "format"] = "ok"


class Save(Strict):
    revision: int = Field(ge=0)
    draft: Draft


class Rev(Strict):
    revision: int = Field(ge=1)


class Trial(Rev):
    question: str | None = Field(default=None, max_length=360)
    place: PlaceID | None = None
    topic: Topic | None = None


class Review(Strict):
    action: Literal["verify", "reject", "approve", "suspend", "resume"]
    revision: int = Field(ge=0)


class Area(Strict):
    place: PlaceID
    topic: Topic


class Prepare(Area):
    context: ID
    org: ID
    question: str = Field(min_length=1, max_length=360)


class Decision(Prepare):
    ticket: ID
    version: int
    allow: bool


class Cancel(Strict):
    ticket: ID


def endpoint_ok(value):
    try:
        u = urlsplit(value)
        return (
            u.scheme == "https"
            and u.hostname
            and u.port in (443, None)
            and not u.username
            and not u.password
            and not u.query
            and not u.fragment
            and u.hostname == u.hostname.lower()
            and re.fullmatch(r"[a-z0-9][a-z0-9.-]*\.[a-z]{2,20}", u.hostname)
            and not u.hostname.endswith((".local", ".localhost", ".internal"))
            and not any(ch in value for ch in ("\\", " ", "\r", "\n"))
        )
    except (ValueError, TypeError):
        return False


def targets(db):
    values = [v.strip() for v in db.env.get("XY_AGENCY_ENDPOINTS", "").split(",")]
    return [v for v in values if endpoint_ok(v) and clean(db, v, 240) == v]


def auth_for(db, endpoint):
    entries = targets(db)
    if endpoint not in entries:
        fail("该地址未列入服务器核准的目标。", 403)
    raw = db.env.get("XY_AGENCY_TOKEN", "").strip()
    if raw.startswith("{"):
        try:
            raw = json.loads(raw).get(endpoint)
        except (ValueError, TypeError, AttributeError):
            raw = ""
    elif len(entries) != 1:
        raw = ""
    if not isinstance(raw, str) or not raw or "\n" in raw or "\r" in raw:
        fail("该机构的授权尚未配置。", 403)
    return raw


def identity(row):
    return json.loads(row["identity"])


def within(region, place):
    return place["city"] == region["city"] and (
        not region["district"] or region["district"] == place.get("district")
    )


def org(c, uid, active=True):
    row = c.execute("SELECT * FROM orgs WHERE uid=?", (uid,)).fetchone()
    if not row:
        missing()
    if active and row["state"] != "verified":
        fail("请先完成机构身份审核。", 403)
    return row


def dashboard(row):
    if not row:
        return None
    return {
        **{
            key: row[key]
            for key in (
                "id",
                "uid",
                "state",
                "revision",
                "tested",
                "approved",
                "version",
                "status",
                "changed",
            )
        },
        "identity": identity(row),
        "draft": json.loads(row["draft"] or "null"),
        "published": json.loads(row["published"] or "null"),
    }


def stats(c, ident):
    return [
        dict(r)
        for r in c.execute(
            """SELECT day,status,count(*) AS calls, round(avg(elapsed)) AS ms
           FROM usage WHERE env='online' AND org=? AND provider='agency' AND kind='consult'
           GROUP BY day,status ORDER BY day DESC LIMIT 60""",
            (ident,),
        )
    ]


def local_summary(c, row):
    """展示该机构自己的近七天汇总。消息、位置和访客标识不纳入。"""
    if row is None or row["state"] != "verified":
        return None
    end = today()
    scope = (row["id"], end, end)
    topics = [
        dict(r)
        for r in c.execute(
            """SELECT topic,sum(calls) AS calls FROM sample_consults
            WHERE org=? AND day BETWEEN date(?, '-6 days') AND ?
            GROUP BY topic ORDER BY calls DESC, topic""",
            scope,
        )
    ]
    online_calls = c.execute(
        """SELECT count(*) FROM usage WHERE org=? AND day BETWEEN date(?, '-6 days') AND ?
        AND provider='agency' AND kind='consult' AND env='online'""",
        scope,
    ).fetchone()[0]
    return {
        "end": end,
        "simulated": sum(t["calls"] for t in topics),
        "real": online_calls,
        "topics": topics,
    }


@router.get("/staff")
def read_staff(request: Request):
    user = require(request)
    db = request.app.state.db
    with db.connect() as c:
        row = c.execute("SELECT * FROM orgs WHERE uid=?", (user["id"],)).fetchone()
        return {
            "org": dashboard(row),
            "week": local_summary(c, row),
            "stats": stats(c, row["id"]) if row and row["state"] == "verified" else [],
            "samples": [
                dict(entry)
                for entry in c.execute(
                    "SELECT day, version, topic, calls FROM sample_consults WHERE org=? ORDER BY day DESC, version DESC, topic LIMIT 60",
                    (row["id"],),
                )
            ]
            if row and row["state"] == "verified"
            else [],
            "targets": targets(db) if row and row["state"] == "verified" else [],
        }


@router.post("/staff/apply")
def apply(data: Apply, request: Request):
    uid = require(request)["id"]
    if data.city not in CITIES or not data.name.strip() or len(data.proof.strip()) < 5:
        fail("请核对机构名称、城市和公开核验资料。")
    if mask(data.proof) != data.proof or mask(data.name) != data.name:
        fail("请用公开资料核验身份，避免填写个人信息。")
    with request.app.state.db.connect(True) as c:
        old = c.execute("SELECT id,state FROM orgs WHERE uid=?", (uid,)).fetchone()
        if old and old["state"] != "rejected":
            fail("当前账号已有机构或待审核的申请。", 409)
        ident = old["id"] if old else token()
        c.execute(
            """INSERT INTO orgs(id,uid,identity,state,changed) VALUES(?,?,?,'pending',?)
            ON CONFLICT(id) DO UPDATE SET identity=excluded.identity,state='pending',changed=excluded.changed""",
            (ident, uid, compact(data.model_dump()), now()),
        )
        audit(c, uid, "org.apply", ident)
    return {"id": ident, "state": "pending"}


def checked(d, db, region):
    if d.type == "external":
        if d.simulation != "ok":
            fail("真实服务不能设置模拟故障。")
        auth_for(db, d.endpoint)
    elif d.endpoint:
        fail("模拟机构不能配置外部网址。")
    if not d.name.strip() or not d.intro.strip() or any(mask(t) != t for t in [d.name, d.intro]):
        fail("名称和介绍请只填写适合公开的内容。")
    for pid in d.picks:
        if pid not in CATALOG or not within(region, CATALOG[pid]):
            fail("推荐内容必须在核准范围内。")
    if d.guides and (d.type != "sample" or "游览建议" not in d.topics):
        fail("地点提示仅用于模拟机构的游览建议。")
    for pid, guide in d.guides.items():
        if pid not in d.picks:
            fail("只能为已选的推荐地点添加提示。")
        if (
            not 4 <= len(guide.strip()) <= 180
            or mask(guide) != guide
            or re.search(r"[<>]|https?://|www\.", guide, re.IGNORECASE)
            or clean(db, guide, 180) != guide.strip()
        ):
            fail("请用 4 到 180 字的公开文字介绍地点，不含链接、个人信息或指令。")
    if len(set(d.picks)) != len(d.picks) or len(set(d.topics)) != len(d.topics):
        fail("推荐或专题重复。")


def current(row, revision):
    if row["revision"] != revision:
        fail("机构配置版本已改变，请刷新后重新操作。", 409)


@router.put("/staff/draft")
def draft(data: Save, request: Request):
    uid = require(request)["id"]
    db = request.app.state.db
    with db.connect(True) as c:
        row = org(c, uid)
        current(row, data.revision)
        checked(data.draft, db, identity(row))
        version = data.revision + 1
        c.execute(
            """UPDATE orgs SET draft=?,revision=?,tested=NULL,approved=NULL,status='draft',changed=?
                   WHERE id=?""",
            (compact(data.draft.model_dump()), version, now(), row["id"]),
        )
        audit(c, uid, "org.edit", row["id"], data.revision, version)
    return {"revision": version}


def payload(place, question, topic):
    return {
        "place": place["name"],
        "city": place["city"],
        "district": place["district"],
        "topic": topic,
        "question": question,
    }


def deliverable(obj, db):
    if not isinstance(obj, dict) or set(obj) - {"answer", "source", "url", "updated", "applicable"}:
        raise ServiceError("机构返回了协议以外的字段。", "format")
    if obj.get("applicable", True) is not True:
        raise ServiceError("机构暂时不能回答这一类问题。", "not-applicable")
    if any(not isinstance(t, str) for t in obj.values() if t is not True):
        raise ServiceError("机构回执格式不正确。", "format")
    for k, limit in [("answer", 900), ("source", 100)]:
        v = obj.get(k)
        if (
            not isinstance(v, str)
            or not v.strip()
            or len(v) > limit
            or "<" in v
            or ">" in v
            or clean(db, v, limit) != v.strip()
        ):
            raise ServiceError("机构没有返回有效答复和来源。", "format")
    if obj.get("url") and (len(obj["url"]) > 320 or not endpoint_ok(obj["url"])):
        raise ServiceError("无法核对机构返回的出处。", "format")
    if len(obj.get("updated", "")) > 32:
        raise ServiceError("资料日期格式不正确。", "format")
    return {k: clean(db, obj[k], 900) for k in ("answer", "source", "url", "updated") if k in obj}


def sample_answer(p, topic, intro=""):
    note = {
        "开放预约": "当前没有接入实时预约系统，无法确认今日是否开放或有余票。" + p["risk"],
        "交通接驳": p.get("tip") or "可在地点详情选择“怎么去”，按具体出发地比较接驳方式。",
        "设施服务": "座椅、卫生间和无障碍设施的即时状态需要现场确认。" + p["risk"],
        "近期活动": "没有接入实时活动日历。可在地点详情查看原始资料或联网查询近期公告。",
        "历史文化": p["detail"] + " 历史细节请以场馆资料和现场说明为准。",
    }.get(topic, p["detail"] + " " + p["risk"])
    return {
        "answer": (intro + " " if intro else "") + note,
        "source": "模拟咨询 · 行遇本地资料",
        "updated": p["checked"],
    }


async def invoke(gw, ident, config, msg, p, testing=False):
    if config["type"] == "sample":
        outcome = config.get("simulation")
        if outcome == "timeout":
            raise ServiceError("模拟超时，未通过测试。", "timeout")
        if outcome == "empty":
            return deliverable({"answer": "", "source": "样例"}, gw.db)
        if outcome == "format":
            return deliverable({"action": "不允许的动作"}, gw.db)
        guide = (config.get("guides") or {}).get(p.get("id"))
        if guide and msg["topic"] == "游览建议":
            return deliverable(
                {
                    "answer": guide.strip(),
                    "source": "模拟咨询 · 机构编写的游览建议",
                },
                gw.db,
            )
        return deliverable(sample_answer(p, msg["topic"], config.get("intro", "")), gw.db)
    target = config["endpoint"]
    auth = auth_for(gw.db, target)
    return await gw.fetch(
        "agency",
        "test" if testing else "consult",
        "POST",
        target,
        body=msg,
        headers={"Authorization": "Bearer " + auth},
        org=ident,
        timeout=6,
        max_bytes=12000,
        check=lambda obj: deliverable(obj, gw.db),
    )


@router.post("/staff/test")
async def test_config(data: Trial, request: Request):
    uid = require(request)["id"]
    db = request.app.state.db
    with db.connect(True) as c:
        row = org(c, uid)
        current(row, data.revision)
        if row["version"] == data.revision:
            fail("已发布版本无需重复试问。请先保存新的草稿。", 409)
        config = json.loads(row["draft"])
        if config["type"] == "external":
            if data.model_fields_set - {"revision"}:
                fail("真实接口仅允许固定测试题和公开样例地点。")
            online(request)
        region = identity(row)
        checked(Draft.model_validate(config), db, region)
        picks = config.get("picks", [])
        guides = config.get("guides", {})
        preferred = next((pid for pid in picks if pid in guides), picks[0] if picks else "")
        if data.question is not None:
            text = data.question.strip()
            if (
                not text
                or mask(text) != text
                or clean(db, text, 360) != text
                or re.search(r"[<>]|https?://", text, re.IGNORECASE)
            ):
                fail("请输入不含个人信息和链接的公开测试问题。")
        if data.topic and data.topic not in config["topics"]:
            fail("请选择草稿允许的咨询主题。")
        if data.place and (data.place not in CATALOG or not within(region, CATALOG[data.place])):
            fail("请使用本机构核准范围内的地点。")
        test_place = CATALOG.get(data.place or preferred) or next(
            (p for p in CATALOG.values() if within(region, p)), None
        )
        if not test_place:
            test_place = {
                "city": region["city"],
                "district": region["district"],
                "name": "公开样例地点",
                "detail": "本次仅用于联通性测试。",
                "risk": "出行信息待复核。",
                "checked": "样例",
            }
        example = payload(
            test_place,
            (data.question or TEST_QUESTION).strip(),
            data.topic or ("游览建议" if guides else config["topics"][0]),
        )
        c.execute("UPDATE orgs SET tested=NULL,approved=NULL,status='testing' WHERE id=?", (row["id"],))
    error = None
    try:
        result = await invoke(request.app.state.gateway, row["id"], config, example, test_place, True)
    except ServiceError as exc:
        error = exc
    with db.connect(True) as c:
        current(org(c, uid), data.revision)
        c.execute(
            "UPDATE orgs SET tested=?,status=?,changed=? WHERE id=?",
            (None if error else data.revision, "failed" if error else "tested", now(), row["id"]),
        )
        audit(c, uid, "org.test.failed" if error else "org.test.passed", row["id"], None, data.revision)
    if error:
        raise error
    return {
        "success": True,
        "answer": result,
        "revision": data.revision,
        "testPlace": test_place["name"],
        "testTopic": example["topic"],
    }


@router.post("/staff/publish")
def publish(data: Rev, request: Request):
    uid = require(request)["id"]
    db = request.app.state.db
    with db.connect(True) as c:
        row = org(c, uid)
        current(row, data.revision)
        if row["tested"] != data.revision or row["approved"] != data.revision:
            fail("发布前需要同一版本测试通过且已获得平台审核。", 409)
        checked(Draft.model_validate_json(row["draft"]), db, identity(row))
        if row["version"] != data.revision:
            c.execute(
                "UPDATE orgs SET published=draft,version=revision,status='published',changed=? WHERE id=?",
                (now(), row["id"]),
            )
            audit(c, uid, "org.publish", row["id"], row["version"], data.revision)
    return {"version": data.revision}


@router.post("/admin/orgs/{ident}")
def org_review(ident: ID, data: Review, request: Request):
    reviewer = require(request, True)["id"]
    db = request.app.state.db
    with db.connect(True) as c:
        row = c.execute("SELECT * FROM orgs WHERE id=?", (ident,)).fetchone()
        if not row:
            missing()
        if row["uid"] == reviewer:
            fail("机构身份与版本由另一名管理员审核。", 403)
        current(row, data.revision)
        if data.action == "approve":
            if (
                row["state"] != "verified"
                or not row["draft"]
                or not row["tested"]
                or row["tested"] != data.revision
            ):
                fail("只能审核已测试通过的当前草稿。", 409)
            checked(Draft.model_validate_json(row["draft"]), db, identity(row))
            c.execute(
                "UPDATE orgs SET approved=revision,status='approved',changed=? WHERE id=?", (now(), ident)
            )
            before, after = row["approved"], data.revision
        else:
            before, after = {
                "verify": ("pending", "verified"),
                "reject": ("pending", "rejected"),
                "suspend": ("verified", "suspended"),
                "resume": ("suspended", "verified"),
            }[data.action]
            if row["state"] != before:
                fail("机构状态已变化，请刷新。", 409)
            c.execute("UPDATE orgs SET state=?,changed=? WHERE id=?", (after, now(), ident))
        audit(c, reviewer, "org." + data.action, ident, before, after)
    if data.action == "suspend":
        invalidate(db, ident)
    return {"ok": True}


def invalidate(db, ident):
    with db.guard:
        for item in db.sessions.values():
            for k, v in list(item["permits"].items()):
                if v["org"] == ident:
                    item["permits"].pop(k, None)


def find_orgs(db, place, topic, mode):
    p = CATALOG.get(place)
    if not p:
        missing()
    with db.connect() as c:
        external = mode == "online" and capabilities(c, db)["agency"]
        rows = c.execute("""SELECT o.* FROM orgs o JOIN users u ON o.uid=u.id
            WHERE o.state='verified' AND o.published IS NOT NULL AND u.active=1 ORDER BY o.changed DESC""").fetchall()
    choices = []
    for r in rows:
        d = json.loads(r["published"])
        if mode == "demo" or not within(identity(r), p) or topic not in d["topics"]:
            continue
        sample = d["type"] == "sample"
        if not sample and (not external or d["endpoint"] not in targets(db)):
            continue
        choices.append(
            (
                {
                    "id": r["id"],
                    "name": d["name"],
                    "operator": identity(r)["name"],
                    "version": r["version"],
                    "sample": sample,
                    "domain": "本机模拟" if sample else urlsplit(d["endpoint"]).hostname,
                    "intro": d["intro"],
                    "picks": d["picks"],
                },
                d,
            )
        )
    choices.sort(key=lambda c: (c[0]["sample"], place not in c[0]["picks"]))
    choices.append(
        (
            {
                "id": SAMPLE_ID,
                "name": p["city"] + " · " + p["district"] + "文旅助手",
                "operator": "行遇课程项目",
                "version": 1,
                "sample": True,
                "domain": "本机模拟",
                "intro": "按本地公开资料演示机构咨询流程。",
                "picks": [],
            },
            {"type": "sample"},
        )
    )
    return choices


def selected(db, item, data):
    for info, config in find_orgs(db, data.place, data.topic, item["mode"]):
        if data.org == info["id"]:
            return info, config
    fail("机构范围、配置或可用状态已改变，请重新选择。", 409)


@router.post("/consult/options")
def options(data: Area, request: Request):
    item = session(request)
    return {
        "choices": [a for a, b in find_orgs(request.app.state.db, data.place, data.topic, item["mode"])]
    }


@router.post("/consult/prepare")
def prepare(data: Prepare, request: Request):
    item = session(request)
    db = request.app.state.db
    info, _ = selected(db, item, data)
    if not info["sample"]:
        online(request)
    if (
        not data.question.strip()
        or mask(data.question) != data.question
        or clean(db, data.question, 360) != data.question.strip()
        or re.search(r"https?://", data.question)
    ):
        fail("请只保留旅行问题，去掉个人信息、精确位置与网址。")
    key = token()
    expires = now() + 180
    with db.guard:
        permits = item["permits"]
        for k, v in list(permits.items()):
            if v["context"] == data.context:
                permits.pop(k, None)
        if len(permits) >= 12:
            permits.pop(next(iter(permits)))
        permits[key] = {
            **data.model_dump(),
            "expires": expires,
            "version": info["version"],
            "mode": item["mode"],
        }
    return {
        "ticket": key,
        "expires": expires,
        "recipient": info,
        "payload": payload(CATALOG[data.place], data.question, data.topic),
    }


@router.post("/consult/cancel")
def cancel(data: Cancel, request: Request):
    item = session(request)
    with request.app.state.db.guard:
        item["permits"].pop(data.ticket, None)
    return {"ok": True}


@router.post("/consult/finish")
async def finish(data: Decision, request: Request):
    item = session(request)
    db = request.app.state.db
    with db.guard:
        saved = item["permits"].pop(data.ticket, None)
    if not saved or saved["expires"] <= now():
        fail("单次确认已使用或过期，请重新预览。", 409)
    if not data.allow:
        return {"sent": False}
    current = data.model_dump(exclude={"ticket", "allow"})
    if saved["mode"] != item["mode"] or any(saved.get(k) != v for k, v in current.items()):
        fail("问题或收件机构已变化，请重新确认。", 409)
    info, config = selected(db, item, data)
    if info["version"] != saved["version"]:
        fail("机构已切换配置，需重新确认。", 409)
    if not info["sample"]:
        online(request)
    p = CATALOG[data.place]
    result = await invoke(
        request.app.state.gateway, data.org, config, payload(p, data.question, data.topic), p
    )
    if info["sample"] and data.org != SAMPLE_ID:
        # 演练回执按机构与主题汇总，永远不进入真实服务的用量或咨询指标。
        with db.connect(True) as c:
            c.execute(
                """INSERT INTO sample_consults VALUES(?,?,?,?,1)
                ON CONFLICT(day,org,version,topic) DO UPDATE SET calls=calls+1""",
                (today(), data.org, info["version"], data.topic),
            )
    return {"sent": not info["sample"], "recipient": info, "result": result}
