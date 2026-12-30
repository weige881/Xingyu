import re
import unicodedata
from typing import Literal

from argon2 import PasswordHasher
from argon2.exceptions import VerificationError
from fastapi import APIRouter, Request, Response
from pydantic import Field

from .core import COOKIE, STRATEGIES, WEIGHTS, fail, now, session, setting, token
from .schema import Strict
from .trips import personal

router = APIRouter(prefix="/api")
hasher = PasswordHasher()
DUMMY = hasher.hash(token())


class Account(Strict):
    name: str = Field(min_length=2, max_length=24)
    password: str = Field(min_length=8, max_length=128)


class Mode(Strict):
    mode: Literal["local", "online", "demo"]


def auth_name(name):
    name = unicodedata.normalize("NFKC", name).strip()
    if not re.fullmatch(r"[\w.-]{2,24}", name):
        fail("请输入 2 到 24 位中文、字母、数字、点或下划线。")
    return name, name.casefold()


def start_session(request, response, uid=None):
    db = request.app.state.db
    sid, item = db.session(request.cookies.get(COOKIE), uid)
    response.set_cookie(COOKIE, sid, httponly=True, samesite="strict", path="/")
    return item


def capabilities(c, db):
    e = db.env
    configured = {
        "bupt": bool(e.get("BUPT_API_KEY") and e.get("BUPT_MODEL")),
        "glm": bool(e.get("GLM_API_KEY")),
        "amap": bool(e.get("AMAP_KEY")),
        "jsmap": bool(e.get("AMAP_JS_KEY") and e.get("AMAP_JS_SECURITY_CODE")),
        "search": bool(e.get("TAVILY_API_KEY")),
        "agency": bool(e.get("XY_AGENCY_ENDPOINTS") and e.get("XY_AGENCY_TOKEN")),
    }
    switches = setting(c, "services", {})
    return {k: status and switches.get(k, True) for k, status in configured.items()}


def initial(db, item):
    user = db.user(item)
    with db.connect() as c:
        return {
            "user": user,
            "channel": item["channel"],
            "mode": item["mode"],
            "caps": capabilities(c, db),
            "weights": setting(c, "weights", WEIGHTS),
            "autoMemory": setting(c, "autoMemory", True),
            "strategy": setting(c, "strategy", STRATEGIES[0]),
            **(personal(c, user["id"]) if user else {}),
        }


@router.get("/bootstrap")
def bootstrap(request: Request, response: Response):
    db = request.app.state.db
    item = db.lookup(request.cookies.get(COOKIE))
    if not item:
        item = start_session(request, response)
    return initial(db, item)


@router.post("/auth/{action}")
def auth(action: Literal["register", "login"], data: Account, request: Request, response: Response):
    session(request)
    name, canonical = auth_name(data.name)
    db = request.app.state.db
    db.throttle("account:" + canonical, 12, 300)
    db.throttle("all_auth", 60, 60)
    if action == "register":
        if len(data.password.strip()) < 8:
            fail("请设置至少 8 位的密码。")
        digest = hasher.hash(data.password)
        uid = token()
        with db.connect(write=True) as c:
            if c.execute("SELECT id FROM users WHERE canonical=?", (canonical,)).fetchone():
                fail("这个名字已经使用，请换一个。", 409)
            c.execute(
                "INSERT INTO users(id,name,canonical,secret,created) VALUES(?,?,?,?,?)",
                (uid, name, canonical, digest, now()),
            )
    else:
        with db.connect() as c:
            record = c.execute("SELECT * FROM users WHERE canonical=?", (canonical,)).fetchone()
        try:
            hasher.verify(record["secret"] if record else DUMMY, data.password)
        except VerificationError:
            fail("账号或密码不正确。", 401)
        if not record or not record["active"]:
            fail("无法使用这个账号。", 401)
        uid = record["id"]
    return initial(db, start_session(request, response, uid))


@router.post("/logout")
def logout(request: Request, response: Response):
    session(request)
    return initial(request.app.state.db, start_session(request, response))


@router.put("/mode")
def mode(data: Mode, request: Request):
    item = session(request)
    db = request.app.state.db
    with db.guard:
        item["mode"] = data.mode
        item["permits"].clear()
        item["mapUntil"] = 0
    return {"mode": item["mode"]}
