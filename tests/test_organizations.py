import json

import httpx
from conftest import admin, client, signup

from app.core import token

FAKE = "https://example.org/agency"
CONFIG = {
    "name": "课程样例咨询",
    "type": "sample",
    "topics": ["历史文化", "游览建议"],
    "picks": ["moon", "bamboo"],
    "intro": "海淀区河岸散步",
    "simulation": "ok",
}


def apply(staff, name="海淀河岸样例"):
    return staff.post(
        "/api/staff/apply",
        json={"name": name, "city": "北京", "district": "海淀区", "proof": "课程测试机构资料"},
    ).json()["id"]


def review(t, ident, action, revision):
    return t.post("/api/admin/orgs/" + ident, json={"action": action, "revision": revision})


def draft(t, revision, config):
    return t.put("/api/staff/draft", json={"revision": revision, "draft": config})


def run_test(t, revision):
    return t.post("/api/staff/test", json={"revision": revision})


def publish(t, revision):
    return t.post("/api/staff/publish", json={"revision": revision})


def setup(app):
    op = admin(app)
    t = client(app)
    signup(t, "样例个人")
    ident = apply(t)
    assert review(op, ident, "verify", 0).status_code == 200
    return op, t, ident


def online(t):
    t.headers["X-XY-Mode"] = "online"
    t.put("/api/mode", json={"mode": "online"})


def message(ident):
    return {
        "place": "moon",
        "topic": "历史文化",
        "context": token(),
        "org": ident,
        "question": "小月河有什么历史？",
    }


def preview(t, body):
    r = t.post("/api/consult/prepare", json=body)
    assert r.status_code == 200
    info = r.json()
    assert info["payload"]["question"] == body["question"]
    return {**body, "ticket": info["ticket"], "allow": True, "version": info["recipient"]["version"]}


def finish(t, p):
    return t.post("/api/consult/finish", json=p)


def test_apply_authority_and_mock_stats(app):
    t = client(app)
    assert t.get("/api/staff").status_code == 401
    signup(t, "第一家样例")
    assert t.get("/api/admin/overview").status_code == 403
    op = admin(app)
    ident = apply(t)
    assert draft(t, 0, CONFIG).status_code == 403
    assert review(t, ident, "verify", 0).status_code == 403
    assert review(op, ident, "verify", 0).status_code == 200
    assert draft(t, 0, {**CONFIG, "picks": ["tea"]}).status_code == 400
    assert (
        draft(
            t, 0, {**CONFIG, "type": "external", "endpoint": "https://example.invalid/unlisted"}
        ).status_code
        == 403
    )
    assert draft(t, 0, CONFIG).status_code == 200
    assert review(op, ident, "approve", 1).status_code == 409
    assert publish(t, 1).status_code == 409
    assert run_test(t, 1).status_code == 200
    assert publish(t, 1).status_code == 409
    assert review(op, ident, "approve", 1).status_code == 200
    assert publish(t, 1).status_code == 200
    guest = client(app)
    msg = message(ident)
    ok = finish(guest, preview(guest, msg)).json()
    assert not ok["sent"] and ok["recipient"]["sample"]
    assert not t.get("/api/staff").json()["stats"]
    samples = t.get("/api/staff").json()["samples"]
    assert len(samples) == 1 and samples[0]["topic"] == "历史文化" and samples[0]["calls"] == 1
    assert set(samples[0]) == {"day", "topic", "calls", "version"}
    for revision, reason in enumerate(("timeout", "empty", "format"), start=2):
        assert draft(t, revision - 1, {**CONFIG, "simulation": reason}).status_code == 200
        assert run_test(t, revision).status_code == 503
        assert publish(t, revision).status_code == 409
        assert t.get("/api/staff").json()["org"]["version"] == 1
        assert preview(guest, msg)["version"] == 1
    other = client(app)
    signup(other, "第二家样例")
    assert other.get("/api/staff").json()["org"] is None
    assert not other.get("/api/staff").json()["samples"]
    assert t.get("/api/staff").json()["samples"] == samples
    assert publish(other, 1).status_code == 404
    assert review(op, ident, "suspend", 4).status_code == 200
    assert guest.post("/api/consult/prepare", json=msg).status_code == 409
    assert review(op, ident, "resume", 4).status_code == 200
    assert preview(guest, msg)["version"] == 1


def test_approved_simulated_transport_minimal_and_single_use(app):
    calls = []

    def receive(r):
        calls.append(json.loads(r.content))
        return httpx.Response(200, json={"answer": "这是一条测试答复。", "source": "到访服务手册"})

    db = app.state.db
    db.env.update(XY_AGENCY_TOKEN=token(), XY_AGENCY_ENDPOINTS=FAKE)
    app.state.gateway.transport = httpx.MockTransport(receive)
    op, t, ident = setup(app)
    valid = {**CONFIG, "type": "external", "endpoint": FAKE}
    assert draft(t, 0, valid).status_code == 200
    assert run_test(t, 1).status_code == 403
    online(t)
    assert run_test(t, 1).status_code == 200
    assert len(calls) == 1
    assert review(op, ident, "approve", 1).status_code == 200
    assert publish(t, 1).status_code == 200
    guest = client(app)
    msg = message(ident)
    assert guest.post("/api/consult/prepare", json=msg).status_code == 409
    online(guest)
    priv = {**msg, "question": "地点坐标116.330000,39.989000"}
    assert guest.post("/api/consult/prepare", json=priv).status_code == 400
    pre = preview(guest, msg)
    assert len(calls) == 1
    assert finish(guest, {**pre, "allow": False}).json() == {"sent": False}
    assert finish(guest, pre).status_code == 409
    for key, value in (
        ("question", "改口"),
        ("place", "bamboo"),
        ("topic", "游览建议"),
        ("org", "local_demo"),
        ("context", token()),
    ):
        pre = preview(guest, msg)
        assert finish(guest, {**pre, key: value}).status_code == 409
        assert finish(guest, pre).status_code == 409
    old = preview(guest, msg)
    preview(guest, msg)
    assert finish(guest, old).status_code == 409
    item = db.lookup(guest.cookies.get("xy_local_session"))
    saved = preview(guest, msg)
    item["permits"][saved["ticket"]]["expires"] = 1
    assert finish(guest, saved).status_code == 409
    session_ticket = preview(guest, msg)
    someone = client(app)
    online(someone)
    assert finish(someone, session_ticket).status_code == 409
    assert len(calls) == 1
    assert finish(guest, session_ticket).json()["sent"]
    assert finish(guest, session_ticket).status_code == 409
    assert len(calls) == 2 and set(calls[-1]) == {"question", "place", "topic", "city", "district"}
    assert t.get("/api/staff").json()["stats"][0]["calls"] == 1
    assert "小月河有什么历史" not in op.get("/api/admin/overview").text
    old = preview(guest, msg)
    assert draft(t, 1, valid).status_code == 200
    assert publish(t, 2).status_code == 409
    assert run_test(t, 2).status_code == 200
    assert review(op, ident, "approve", 2).status_code == 200
    assert publish(t, 2).status_code == 200
    assert finish(guest, old).status_code == 409
    assert len(calls) == 3
    another = preview(guest, msg)
    guest.put("/api/mode", json={"mode": "demo"})
    assert finish(guest, another).status_code == 409
    assert len(calls) == 3


def test_weight_review_rollback_and_modular_controls(app):
    op = admin(app, "管理员乙")
    op2 = admin(app, "管理员甲")
    g = client(app)
    signup(g, "普通用户")
    settings = "/api/admin/controls"
    path = "/api/admin/weights"
    overview = "/api/admin/overview"
    req = {"provider": "official", "category": "facts", "value": 85, "proof": "抽查公告时发现过期信息"}
    assert g.post(path, json=req).status_code == 403
    assert op.post(path, json=req).json()["state"] == "applied"
    old = op.get(overview).json()
    assert old["weights"]["official"] == {"facts": 85, "location": 90, "opinion": 45}
    assert "secret" not in old["users"][0]
    req["value"] = 54
    item = op.post(path, json=req).json()
    assert item["state"] == "pending"
    assert g.get("/api/bootstrap").json()["weights"]["official"]["facts"] == 85
    review_url = path + "/" + item["id"] + "/review"
    assert op.post(review_url, json={"allow": True}).status_code == 403
    assert op2.post(review_url, json={"allow": True}).status_code == 200
    assert op.get(overview).json()["weights"]["official"]["facts"] == 54
    last = next(r for r in op.get(overview).json()["audit"] if r["action"] == "weight.change")
    undo = "/api/admin/rollback/" + str(last["id"])
    assert op.post(undo).status_code == 200
    assert op.post(undo).status_code == 409
    assert g.get("/api/bootstrap").json()["weights"]["official"]["facts"] == 85
    assert op.put(settings, json={**old["controls"], "strategy": "scene"}).status_code == 200
    assert g.get("/api/bootstrap").json()["strategy"] == "scene"
    last = next(r for r in op.get(overview).json()["audit"] if r["action"] == "policy.change")
    assert op.post("/api/admin/rollback/" + str(last["id"])).status_code == 200
    assert g.get("/api/bootstrap").json()["strategy"] == old["controls"]["strategy"]
    assert op.put("/api/admin/service", json={"key": "autoMemory", "enabled": False}).status_code == 200
    assert g.get("/api/bootstrap").json()["autoMemory"] is False
    ident = g.get("/api/bootstrap").json()["user"]["id"]
    assert op.put("/api/admin/users/" + ident, json={"active": False}).status_code == 200
    assert g.get("/api/staff").status_code == 401
    assert op.put("/api/admin/users/" + ident, json={"active": True}).status_code == 200


def test_curated_notes_respect_district_topic_and_version(app):
    op, t, ident = setup(app)
    guest = client(app)
    note = "沿河走一小段，看到树荫就停下来歇一会儿。"
    x = {**CONFIG, "guides": {"moon": note}}
    for bad in [
        {**x, "picks": ["bamboo"]},
        {**x, "guides": {"tea": note}},
        {**x, "topics": ["历史文化"]},
        {**x, "guides": {"moon": "https://example.org/"}},
        {**x, "guides": {"moon": "<script>文本"}},
        {**x, "guides": {"moon": "联系这个号码 13900000000"}},
        {**x, "guides": {"moon": "不能多于限定字数" * 23}},
    ]:
        assert draft(t, 0, bad).status_code == 400
    assert draft(t, 0, x).status_code == 200
    assert run_test(t, 1).json()["answer"]["answer"] == note
    assert t.get("/api/staff").json()["week"]["simulated"] == 0
    assert review(op, ident, "approve", 1).status_code == 200
    assert publish(t, 1).status_code == 200
    consult = {**message(ident), "topic": "游览建议", "question": "哪段适合慢慢散步？"}
    previewed = preview(guest, consult)
    assert note not in json.dumps(previewed, ensure_ascii=False)
    assert finish(guest, previewed).json()["result"]["answer"] == note
    assert finish(guest, previewed).status_code == 409
    for q in [message(ident), {**consult, "place": "bamboo"}]:
        assert note not in finish(guest, preview(guest, q)).json()["result"]["answer"]
    weekly = t.get("/api/staff").json()["week"]
    assert weekly["simulated"] == 3 and weekly["real"] == 0
    assert weekly["topics"][0] == {"topic": "游览建议", "calls": 2}
    assert not guest.get("/api/staff").is_success
    assert draft(t, 1, {**x, "guides": {"moon": "另一份尚未复核的提示"}}).status_code == 200
    assert publish(t, 2).status_code != 200
    assert finish(guest, preview(guest, consult)).json()["result"]["answer"] == note


def test_sample_trial_must_use_valid_scope_and_is_not_a_visit(app):
    op, t, ident = setup(app)
    assert draft(t, 0, CONFIG).status_code == 200
    for invalid in [
        {"question": "   "},
        {"place": "tea"},
        {"topic": "交通接驳"},
        {"question": "联系 13900000000"},
    ]:
        assert t.post("/api/staff/test", json={"revision": 1, **invalid}).status_code == 400
    s = t.get("/api/staff").json()
    assert not s["org"]["tested"] and s["org"]["status"] == "draft"
    r = t.post(
        "/api/staff/test",
        json={
            "revision": 1,
            "place": "bamboo",
            "topic": "游览建议",
            "question": "有适合慢慢散步的地方吗？",
        },
    )
    assert r.json()["testPlace"] == "紫竹院公园" and r.json()["testTopic"] == "游览建议"
    assert t.get("/api/staff").json()["week"]["simulated"] == 0
    assert review(op, ident, "approve", 1).status_code == 200
    assert publish(t, 1).status_code == 200
    assert run_test(t, 1).status_code == 409
