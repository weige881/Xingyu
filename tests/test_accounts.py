import copy

from conftest import chat, client, plan, public_plan, signup

from app.core import token


def test_localhost_session_and_guest(app):
    t = client(app)
    r = t.get("/api/bootstrap")
    assert r.json()["user"] is None and "chats" not in r.json()
    assert not any(r.json()["caps"].values())
    assert t.get("/api/health", headers={"Host": "external.invalid"}).status_code == 403
    assert t.get("/.env").status_code == 404
    assert (
        t.put(
            "/api/mode", json={"mode": "online"}, headers={"Origin": "https://unknown.invalid"}
        ).status_code
        == 403
    )
    assert t.post("/api/logout", headers={"X-XY-Channel": ""}).status_code == 409
    assert t.post("/api/logout", headers={"X-Xingyu": ""}).status_code == 403
    marker = "匿名测试-" + token()
    s = chat()
    s["turns"] = [{"id": token(), "text": marker, "kind": "listen", "reply": "我在听。"}]
    assert (
        t.put("/api/chats/" + s["id"], json={"chat": s, "action": "turn", "op": token()}).status_code == 401
    )
    assert t.post("/api/shares", json=public_plan()).status_code == 401
    logout = t.post("/api/logout").json()
    assert "chats" not in logout and marker not in str(logout)
    for f in app.state.db.folder.glob("*.sqlite3*"):
        assert marker.encode() not in f.read_bytes()
    assert marker not in str(app.state.db.sessions)


def test_login_isolation_and_preferences(app):
    a, b, second = client(app), client(app), client(app)
    data = signup(a, "旅行者甲")
    signup(b, "旅行者乙")
    signup(second, "", data)
    library = {
        "rev": 0,
        "profile": {
            "mode": "confirm",
            "pending": {},
            "fields": {"tags": ["water"]},
            "blocked": [],
            "locked": [],
            "deniedAreas": [],
        },
        "bookmarks": ["moon"],
        "copies": [{"id": token(), "at": 12, "plan": plan()}],
        "live": [],
    }
    assert a.put("/api/library", json=library).json() == {"rev": 1}
    assert second.put("/api/library", json=library).status_code == 409
    result = second.get("/api/bootstrap").json()["library"]
    assert result["bookmarks"] == ["moon"]
    assert result["profile"]["fields"] == {"tags": ["water"]}
    assert b.get("/api/bootstrap").json()["library"] is None
    result["profile"]["mode"] = "off"
    assert a.put("/api/library", json=result).status_code == 200
    result["rev"] = 2
    result["profile"]["fields"] = {"city": "成都"}
    assert a.put("/api/library", json=result).status_code == 400
    result["profile"]["fields"] = {"address": "不应保存的地址"}
    assert a.put("/api/library", json=result).status_code == 400
    assert "chats" not in a.post("/api/logout").json()
    assert a.put("/api/library", json=library).status_code == 409
    assert data["password"].encode() not in app.state.db.path.read_bytes()


def test_plan_conflicts_and_deletion(app):
    a, b, other = client(app), client(app), client(app)
    data = signup(a, "有计划的旅人")
    signup(b, "其他旅人")
    signup(other, "", data)
    v = chat()
    v["plan"] = plan()
    url = "/api/chats/" + v["id"]
    body = {"op": token(), "action": "turn", "chat": v}
    assert a.put(url, json=body).json()["rev"] == 1
    assert a.put(url, json=body).json()["repeated"]
    assert b.put(url, json=body).status_code == 404
    assert b.delete(url + "?rev=1").status_code == 404
    assert not b.get("/api/bootstrap").json()["chats"]
    v["rev"] = 1
    proposal = copy.deepcopy(v["plan"])
    proposal["days"][0]["stops"].reverse()
    v["proposal"] = {"plan": proposal, "id": token(), "base": 1}
    assert a.put(url, json={**body, "op": token()}).json()["rev"] == 2
    remote = other.get("/api/bootstrap").json()["chats"][0]
    remote["proposal"] = None
    remote["plan"].update(version=2, manual=True)
    remote["plan"]["days"][0]["stops"][0]["minutes"] = 120
    assert other.put(url, json={"op": token(), "chat": remote, "action": "manual"}).json()["rev"] == 3
    v.update(rev=2, proposal=None, plan={**proposal, "version": 2})
    assert a.put(url, json={**body, "action": "accept", "op": token()}).status_code == 409
    assert a.get("/api/bootstrap").json()["chats"][0]["plan"] == remote["plan"]
    v["rev"] = 3
    assert a.put(url, json={**body, "op": token()}).status_code == 409
    assert a.put(url, json={**body, "action": "accept", "op": token()}).status_code == 409
    assert other.delete(url + "?rev=3").status_code == 200
    v["rev"] = 0
    assert a.put(url, json=body).status_code == 404
    assert not a.get("/api/bootstrap").json()["chats"]


def test_share_whitelist(app):
    a, b = client(app), client(app)
    signup(a, "分享者")
    signup(b, "收件人")
    p = public_plan()
    assert a.post("/api/shares", json={**p, "origin": "北邮"}).status_code == 422
    assert a.post("/api/shares", json={**p, "days": [{**p["days"][0], "city": "上海"}]}).status_code == 400
    link = a.post("/api/shares", json=p)
    assert link.status_code == 200
    path = "/api/shares/" + link.json()["id"]
    assert b.get(path).json() == {"value": p}
    assert client(app).get(path).json() == {"value": p}
    assert b.delete(path).status_code == 404
    assert a.delete(path).status_code == 200
    assert b.get(path).status_code == 404


def test_valid_preview_and_feedback(app):
    a = client(app)
    signup(a, "试用者甲")
    v = chat()
    v["plan"] = plan()
    v["turns"] = [{"id": token(), "text": "这是旅行", "kind": "plan", "reply": "好啊"}]
    url = "/api/chats/" + v["id"]

    def save(action="turn"):
        r = a.put(url, json={"op": token(), "chat": v, "action": action})
        assert r.status_code == 200
        v["rev"] = r.json()["rev"]

    save()
    proposal = copy.deepcopy(v["plan"])
    proposal["days"][0]["stops"].reverse()
    v["proposal"] = {"plan": proposal, "id": token(), "base": 1}
    save()
    v.update(proposal=None, plan={**proposal, "version": 2})
    save("accept")
    for val in (1, -1, 0, 1):
        v["turns"][0]["vote"] = val
        save("feedback")
    with app.state.db.connect() as c:
        rows = c.execute("SELECT kind,total FROM metrics").fetchall()
        assert dict(rows) == {"turn": 2, "up": 1, "down": 0}


def test_expired_preview_keeps_edited_plan(app, monkeypatch):
    from app import trips

    t = client(app)
    signup(t, "预览时效检查")
    v = chat()
    v["plan"] = plan()
    url = "/api/chats/" + v["id"]

    def save(action="turn"):
        return t.put(url, json={"action": action, "chat": v, "op": token()})

    assert save().status_code == 200
    v["rev"] = 1
    alt = copy.deepcopy(v["plan"])
    alt["days"][0]["stops"].reverse()
    v["proposal"] = {"plan": alt, "id": token(), "base": 1, "expires": trips.now() + 60000}
    assert save().status_code == 200
    stored = t.get("/api/bootstrap").json()["chats"][0]
    assert stored["proposal"]["expires"] <= trips.now() + 1800
    future = trips.now() + 1801
    monkeypatch.setattr(trips, "now", lambda: future)
    v.update(rev=2, proposal=None, plan={**alt, "version": 2})
    assert save("accept").status_code == 409
    assert t.get("/api/bootstrap").json()["chats"][0]["plan"] == stored["plan"]
