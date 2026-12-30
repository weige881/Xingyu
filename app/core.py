"""本机应用的持久化边界、配置和临时会话。"""

import hashlib
import json
import os
import re
import secrets
import sqlite3
import threading
import time
from collections import defaultdict, deque
from contextlib import contextmanager
from datetime import datetime, timedelta, timezone
from pathlib import Path

from dotenv import dotenv_values
from fastapi import HTTPException, Request

from .bundles import edition, read_catalog

ROOT = Path(__file__).resolve().parent.parent
TZ = timezone(timedelta(hours=8))
VERSION = "1.0.0"
COOKIE = "xy_local_session"
PROVIDERS = ("bupt", "glm", "amap", "search", "jsmap", "agency")
STRATEGIES = ("gentle", "scene", "direct", "pace", "radius", "company", "time")
WEIGHTS = {
    "official": {"facts": 95, "location": 90, "opinion": 45},
    "advisor": {"facts": 45, "location": 45, "opinion": 76},
    "trip": {"facts": 55, "location": 45, "opinion": 76},
    "editorial": {"facts": 65, "location": 55, "opinion": 68},
    "map": {"facts": 60, "location": 94, "opinion": 35},
    "reference": {"facts": 75, "location": 70, "opinion": 35},
}


def now():
    return int(time.time())


def today():
    return datetime.now(TZ).date().isoformat()


def compact(obj):
    return json.dumps(obj, ensure_ascii=False, separators=(",", ":"), allow_nan=False)


def fail(detail, code=400):
    raise HTTPException(code, detail)


def missing():
    fail("没有找到这项内容，可能已删除或无权查看。", 404)


def token(size=24):
    return secrets.token_urlsafe(size)


def valid_id(value):
    return isinstance(value, str) and re.fullmatch(r"[a-zA-Z0-9_-]{8,70}", value)


def read_data(name):
    return json.loads((ROOT / "data" / f"{name}.json").read_text(encoding="utf8"))


DATA_VERSION = edition(read_catalog(ROOT))
CITIES = read_data("cities")
CATALOG = {p["id"]: p for p in read_data("catalog")}
GEO = read_data("geo")


def installation(directory):
    return hashlib.sha256(str(Path(directory).resolve()).casefold().encode()).hexdigest()[:16]


def configuration(overrides=None):
    # 测试和还原演练显式传入字典，避免误用开发者配置。
    if overrides is not None:
        return {str(k): str(v) for k, v in overrides.items() if v is not None}
    source = dotenv_values(ROOT / ".env", interpolate=False)
    return {k: os.environ.get(k, v or "") for k, v in source.items()} | {
        k: v for k, v in os.environ.items() if k.startswith("XY_")
    }


def limit(env, name, fallback):
    try:
        return max(0, min(100000, int(env.get(name, fallback))))
    except ValueError:
        return 0


def setting(c, key, default):
    entry = c.execute("SELECT value FROM settings WHERE name=?", (key,)).fetchone()
    return json.loads(entry[0]) if entry else default


def change(c, key, value):
    c.execute("INSERT OR REPLACE INTO settings(name,value) VALUES(?,?)", (key, compact(value)))


def audit(c, uid, action, ident="", before=None, after=None):
    row = c.execute(
        "INSERT INTO audit(at,actor,action,target,old,new) VALUES(?,?,?,?,?,?)",
        (now(), uid, action, str(ident), compact(before), compact(after)),
    )
    return row.lastrowid


SCHEMA = """
CREATE TABLE IF NOT EXISTS users(
 id TEXT PRIMARY KEY, name TEXT NOT NULL, canonical TEXT UNIQUE NOT NULL,
 secret TEXT NOT NULL, admin INTEGER NOT NULL DEFAULT 0, active INTEGER NOT NULL DEFAULT 1,
 created INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS collections(
 uid TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE, rev INTEGER NOT NULL, value TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS chats(
 id TEXT PRIMARY KEY, uid TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 rev INTEGER NOT NULL, modified INTEGER NOT NULL, data TEXT NOT NULL, last_op TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS by_owner ON chats(uid,modified DESC);
CREATE TABLE IF NOT EXISTS retired(id TEXT PRIMARY KEY,at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS shares(
 id TEXT PRIMARY KEY, uid TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 created INTEGER NOT NULL, value TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS orgs(
 id TEXT PRIMARY KEY, uid TEXT UNIQUE NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 identity TEXT NOT NULL, state TEXT NOT NULL, revision INTEGER NOT NULL DEFAULT 0,
 draft TEXT, tested INTEGER, approved INTEGER, published TEXT, version INTEGER,
 status TEXT, changed INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS settings(name TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS audit(
 id INTEGER PRIMARY KEY, at INTEGER NOT NULL, actor TEXT NOT NULL, action TEXT NOT NULL,
 target TEXT NOT NULL, old TEXT, new TEXT);
CREATE TABLE IF NOT EXISTS changes(
 id TEXT PRIMARY KEY, author TEXT NOT NULL, category TEXT NOT NULL,
 original TEXT NOT NULL, proposed TEXT NOT NULL, evidence TEXT NOT NULL,
 state TEXT NOT NULL, created INTEGER NOT NULL, reviewer TEXT);
CREATE TABLE IF NOT EXISTS usage(
 id TEXT PRIMARY KEY, day TEXT NOT NULL, at INTEGER NOT NULL, env TEXT NOT NULL,
 provider TEXT NOT NULL, kind TEXT NOT NULL, model TEXT NOT NULL,
 status TEXT NOT NULL, elapsed INTEGER NOT NULL DEFAULT 0, input INTEGER NOT NULL DEFAULT 0,
 output INTEGER NOT NULL DEFAULT 0, units INTEGER NOT NULL DEFAULT 0, org TEXT NOT NULL DEFAULT '');
CREATE INDEX IF NOT EXISTS by_day ON usage(day,provider);
CREATE TABLE IF NOT EXISTS sample_consults(
 day TEXT NOT NULL, org TEXT NOT NULL, version INTEGER NOT NULL, topic TEXT NOT NULL,
 calls INTEGER NOT NULL, PRIMARY KEY(day,org,version,topic));
CREATE TABLE IF NOT EXISTS metrics(
 day TEXT NOT NULL, env TEXT NOT NULL, strategy TEXT NOT NULL, kind TEXT NOT NULL,
 total INTEGER NOT NULL, PRIMARY KEY(day,env,strategy,kind));
PRAGMA user_version=1;
"""


class Store:
    def __init__(self, directory, env):
        self.folder = Path(directory).resolve()
        self.folder.mkdir(parents=True, exist_ok=True)
        self.path = self.folder / "xingyu.sqlite3"
        self.env = env
        self.guard = threading.RLock()
        self.sessions = {}
        self.rates = defaultdict(deque)
        self.cache = {}
        with self.connect() as c:
            c.execute("PRAGMA journal_mode=WAL")
            if c.execute("PRAGMA user_version").fetchone()[0] > 1:
                raise RuntimeError("本机数据版本较新，启动已暂停。请使用与备份相配的应用版本。")
            c.executescript(SCHEMA)

    @contextmanager
    def connect(self, write=False):
        c = sqlite3.connect(self.path, timeout=8)
        c.row_factory = sqlite3.Row
        try:
            c.execute("PRAGMA foreign_keys=ON")
            if write:
                c.execute("BEGIN IMMEDIATE")
            yield c
            c.commit()
        except BaseException:
            c.rollback()
            raise
        finally:
            c.close()

    def throttle(self, key, count=12, duration=60):
        with self.guard:
            tick = now()
            q = self.rates[key]
            while q and q[0] <= tick - duration:
                q.popleft()
            if len(q) >= count:
                fail("操作有些频繁，稍后再试。", 429)
            q.append(tick)
            if len(self.rates) > 512:
                for k, recent in list(self.rates.items()):
                    if not recent or recent[-1] < tick - 3600:
                        del self.rates[k]

    def release(self, sid):
        with self.guard:
            self.sessions.pop(sid, None)

    def session(self, old_sid, uid=None):
        with self.guard:
            self.release(old_sid)
            sid = token(32)
            item = {
                "uid": uid,
                "until": now() + (86400 if uid else 3600),
                "mode": "local",
                "permits": {},
                "mapUntil": 0,
                "channel": token(12),
            }
            self.sessions[sid] = item
            if len(self.sessions) > 500:
                self.release(next(iter(self.sessions)))
            return sid, item

    def lookup(self, sid):
        with self.guard:
            current = now()
            for key, item in list(self.sessions.items()):
                if item["until"] < current:
                    self.release(key)
                else:
                    for ticket, record in list(item["permits"].items()):
                        if record["expires"] < current:
                            del item["permits"][ticket]
            item = self.sessions.get(sid)
            if item:
                item["until"] = current + (86400 if item["uid"] else 3600)
            return item

    def user(self, item):
        if not item or not item.get("uid"):
            return None
        with self.connect() as c:
            user = c.execute(
                """SELECT u.id,u.name,u.admin,COALESCE(o.state,'') AS org
                FROM users u LEFT JOIN orgs o ON o.uid=u.id WHERE u.id=? AND active=1""",
                (item["uid"],),
            ).fetchone()
        if not user:
            fail("登录已失效，请重新登录。", 401)
        return dict(user)


def session(request: Request):
    item = request.app.state.db.lookup(request.cookies.get(COOKIE))
    if not item:
        fail("会话已过期，请刷新后再试。", 401)
    # 应用内的读取也必须属于当前窗口，地图资源 GET 没有自定义请求头。
    channel = request.headers.get("X-XY-Channel")
    if (channel is not None or request.method not in ("GET", "HEAD")) and channel != item["channel"]:
        fail("窗口里的账号状态已经变化，请刷新后再试。", 409)
    return item


def require(request: Request, admin=False):
    item = session(request)
    user = request.app.state.db.user(item)
    if not user:
        fail("请先登录。", 401)
    if admin and not user["admin"]:
        fail("此入口仅对平台管理员开放。", 403)
    return user


def metric(c, env, strategy, kind, count=1):
    if env == "demo":
        return
    c.execute(
        """INSERT INTO metrics VALUES(?,?,?,?,?) ON CONFLICT(day,env,strategy,kind)
           DO UPDATE SET total=total+excluded.total""",
        (today(), env, strategy if strategy in STRATEGIES else "gentle", kind, count),
    )
