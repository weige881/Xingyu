import json

import httpx
from conftest import client

from app.core import change, token


def configured(app, handler):
    e = app.state.db.env
    e.update(
        BUPT_MODEL="test-model",
        BUPT_API_KEY=token(),
        GLM_API_KEY=token(),
        AMAP_KEY=token(),
        TAVILY_API_KEY=token(),
        AMAP_JS_KEY=token(),
        AMAP_JS_SECURITY_CODE=token(),
    )
    app.state.gateway.transport = httpx.MockTransport(handler)
    t = client(app)
    t.headers["X-XY-Mode"] = "online"
    return t


def turn_online(t):
    assert t.put("/api/mode", json={"mode": "online"}).status_code == 200


def payload():
    args = {"action": "listen", "city": "", "tags": [], "reply": "我在听，慢慢说就好。"}
    return {
        "choices": [
            {
                "message": {
                    "tool_calls": [
                        {
                            "type": "function",
                            "function": {"name": "understand_trip", "arguments": json.dumps(args)},
                        }
                    ]
                }
            }
        ],
        "usage": {"prompt_tokens": 22, "completion_tokens": 44},
    }


def test_unavailable_local_demo_and_disabled(app):
    calls = []

    def handler(r):
        calls.append(r.url.host)
        return httpx.Response(200, json=payload())

    t = configured(app, handler)
    paths = [
        ("/api/tools/dialog", {"text": "我好累"}),
        ("/api/tools/search", {"id": "bamboo"}),
        ("/api/tools/places", {"city": "三亚", "q": "公园"}),
        ("/api/tools/jsmap", {}),
    ]
    for mode in ("demo", "local"):
        t.put("/api/mode", json={"mode": mode})
        for url, body in paths:
            assert t.post(url, json=body).status_code == 403
    turn_online(t)
    with app.state.db.connect(True) as c:
        change(c, "services", {"bupt": False, "glm": False, "amap": False, "jsmap": False, "search": False})
    for url, body in paths:
        assert t.post(url, json=body).status_code == 403
    assert calls == []


def test_fallback_redaction_aggregate_usage_and_cap(app):
    calls = []

    def handler(r):
        calls.append((r.url.host, r.content))
        if len(calls) == 1:
            raise httpx.ReadTimeout("模拟超时", request=r)
        return httpx.Response(200, json=payload())

    app.state.db.env.update(XY_DAILY_MODEL="2")
    t = configured(app, handler)
    turn_online(t)
    data = {"text": "手机号码13812345678，位置116.388881,39.988888，我累了"}
    result = t.post("/api/tools/dialog", json=data)
    assert result.status_code == 200
    assert result.json()["provider"] == "glm" and result.json()["fallback"]
    assert all(b"13812345678" not in body and b"116.388881" not in body for _, body in calls)
    assert t.post("/api/tools/dialog", json=data).status_code == 429
    with app.state.db.connect() as c:
        assert [tuple(x) for x in c.execute("SELECT provider,status,input,output FROM usage")] == [
            ("bupt", "timeout", 0, 0),
            ("glm", "ok", 22, 44),
        ]
    assert len(calls) == 2
    assert data["text"].encode() not in app.state.db.path.read_bytes()


def test_rate_limit_bad_tool_and_disallowed_fallback(app):
    calls = []

    def handler(r):
        calls.append(r.url.host)
        if len(calls) == 1:
            return httpx.Response(429, json={"debug": "不回显给用户"})
        msg = payload()
        msg["choices"][0]["message"]["tool_calls"][0]["function"]["name"] = "write_plan"
        return httpx.Response(200, json=msg)

    t = configured(app, handler)
    turn_online(t)
    app.state.db.env.update(XY_ALLOW_FALLBACK="false")
    r = t.post("/api/tools/dialog", json={"text": "帮我规划"})
    assert r.status_code == 429 and "不回显" not in r.text
    assert t.post("/api/tools/dialog", json={"text": "试试"}).status_code == 503
    assert calls == ["myai.bupt.edu.cn"] * 2
    assert t.post("/api/tools/dialog", json={"text": "旅途", "arbitrary": 123}).status_code == 422
    assert t.post("/api/tools/places", json={"q": "遛弯", "city": "不存在的地方"}).status_code == 400
    assert (
        t.post(
            "/api/tools/route", json={"city": "北京", "start": {"id": "bamboo"}, "end": {"id": "tea"}}
        ).status_code
        == 400
    )
    assert len(calls) == 2


def test_search_minimum_cache_and_credential_boundary(app):
    calls = []

    def handler(r):
        calls.append(r)
        return httpx.Response(
            200,
            json={
                "results": [
                    {"title": "公开公告", "url": "https://example.gov.cn/page"},
                    {"title": "不应展示", "url": "javascript:void(0)"},
                ]
            },
        )

    t = configured(app, handler)
    turn_online(t)
    for _ in range(2):
        obj = t.post("/api/tools/search", json={"id": "moon", "topic": "开放与预约"}).json()
        assert len(obj["sites"]) == 1
    body = json.loads(calls[0].content)
    assert "小月河" in body["query"] and "text" not in body and body["search_depth"] == "basic"
    assert len(calls) == 1
    with app.state.db.connect(True) as c:
        change(c, "services", {"search": False})
    assert t.post("/api/tools/search", json={"id": "moon"}).status_code == 403
    for key in ("TAVILY_API_KEY", "AMAP_KEY", "AMAP_JS_SECURITY_CODE", "AMAP_JS_KEY", "BUPT_API_KEY"):
        assert app.state.db.env[key] not in t.get("/api/bootstrap").text


def test_jsmap_permission_expiry_and_proxy(app):
    calls = []

    def handler(r):
        calls.append(r)
        return httpx.Response(200, content=b"valid", headers={"Content-Type": "application/octet-stream"})

    t = configured(app, handler)
    path = "/_AMapService/v4/map/styles"
    assert t.get(path).status_code == 404
    turn_online(t)
    assert t.get(path).status_code == 404
    assert set(t.post("/api/tools/jsmap").json()) == {"key"}
    assert t.get("/_AMapService/v5/other").status_code == 404
    assert t.get(path).content == b"valid"
    assert len(calls) == 1 and calls[0].url.host == "webapi.amap.com"
    assert calls[0].url.params.get("jscode") == app.state.db.env["AMAP_JS_SECURITY_CODE"]
    assert t.put("/api/mode", json={"mode": "local"}).status_code == 200
    assert t.get(path).status_code == 404
    assert len(calls) == 1


def test_missing_credentials_are_never_sent(app):
    t = client(app)
    turn_online(t)
    t.headers["X-XY-Mode"] = "online"
    assert t.post("/api/tools/places", json={"city": "成都", "q": "茶馆"}).status_code == 403
    assert t.get("/api/tools/weather/北京").status_code == 403
    assert t.post("/api/tools/dialog", json={"text": "你好"}).status_code == 403
    with app.state.db.connect() as c:
        assert not c.execute("SELECT 1 FROM usage").fetchone()


def test_map_frame_is_empty_until_app_chooses_online(app):
    def handler(_request):
        raise AssertionError("纯地图容器不应请求上游")

    t = configured(app, handler)
    f = t.get("/_map")
    assert f.status_code == 200
    assert f.headers["X-Frame-Options"] == "SAMEORIGIN"
    assert f.headers["Content-Security-Policy"] == "frame-ancestors 'self'"
    assert "script" not in f.text and "http" not in f.text
    assert t.get("/api/bootstrap").headers["X-Frame-Options"] == "DENY"
    assert t.get("/api/tools/weather/成都", headers={"X-XY-Channel": token()}).status_code == 409
    assert t.post("/api/tools/jsmap").status_code == 403


def test_full_map_batches_and_cache(app):
    from app.core import CATALOG, GEO

    sizes = []

    def handler(req):
        points = req.url.params["locations"].split("|")
        sizes.append(len(points))
        assert len(points) <= 20
        return httpx.Response(200, json={"status": "1", "locations": ";".join(points)})

    t = configured(app, handler)
    turn_online(t)
    ids = list(CATALOG)[:40]
    for order in [ids, ids[::-1]]:
        body = {"points": [{"id": k} for k in order]}
        result = t.post("/api/tools/points", json=body)
        assert result.status_code == 200
        assert result.json()["points"] == [[round(c, 6) for c in GEO[k]] for k in order]
    assert sizes == [20, 20]
