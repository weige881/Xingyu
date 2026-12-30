"""每个用例独立数据库，默认不给外部服务任何密钥。"""

import secrets

import pytest
from fastapi.testclient import TestClient

from app.api import create_app
from app.core import token

URL = "http://127.0.0.1:4396"


@pytest.fixture
def app(tmp_path):
    return create_app(tmp_path, {})


def client(app):
    t = TestClient(app, base_url=URL, headers={"X-Xingyu": "1"})
    r = t.get("/api/bootstrap")
    assert r.status_code == 200
    t.headers["X-XY-Channel"] = r.json()["channel"]
    return t


def signup(t, name, credentials=None):
    data = credentials or {"name": name, "password": secrets.token_urlsafe(18)}
    r = t.post("/api/auth/" + ("login" if credentials else "register"), json=data)
    assert r.status_code == 200
    t.headers["X-XY-Channel"] = r.json()["channel"]
    return data


def admin(app, name="本地管理员"):
    t = client(app)
    signup(t, name)
    with app.state.db.connect(True) as c:
        c.execute("UPDATE users SET admin=1 WHERE name=?", (name,))
    return t


def chat():
    return {
        "id": token(),
        "rev": 0,
        "time": 10,
        "title": "周末散步",
        "turns": [],
        "cities": ["北京"],
        "facts": {"city": "北京"},
        "declined": [],
        "asked": [],
        "focus": "",
        "lastIds": [],
        "prevFocus": "",
        "seen": [],
        "quiet": False,
        "plan": None,
        "proposal": None,
        "photoIds": [],
        "photoIndex": 0,
    }


def public_plan():
    return {
        "days": [
            {
                "city": "北京",
                "start": 540,
                "stops": [{"id": "moon", "minutes": 35}, {"id": "bamboo", "minutes": 45}],
            }
        ],
        "pace": "慢慢来",
        "move": "mixed",
    }


def plan():
    p = public_plan()
    p["days"][0]["transfer"] = False
    return {
        **p,
        "title": "只在自己账号可见的行程",
        "version": 1,
        "origin": "私有起点",
        "manual": False,
        "company": "朋友",
        "date": "2027-01-02",
        "notes": [],
        "budget": 200,
    }
