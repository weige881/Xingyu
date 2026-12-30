"""第三方服务的唯一计费入口。只记调用元数据，正文和请求地址不进日志。"""

import asyncio
import json
import re
import time

import httpx
from fastapi import Request

from .core import limit, now, session, setting, today, token
from .identity import capabilities

PROVIDER_LABEL = {
    "bupt": "北邮",
    "glm": "智谱",
    "amap": "高德",
    "search": "网页检索",
    "jsmap": "在线地图",
    "agency": "文旅咨询",
}
DENIED = "当前模式未开启这项联网能力。"
MODEL_ID = re.compile(r"^[a-zA-Z0-9][a-zA-Z0-9._/-]{0,60}$")
CAMPUS = "https://myai.bupt.edu.cn/llm-gw/v1"
ZHIPU = "https://open.bigmodel.cn/api/paas/v4"
REST = "https://restapi.amap.com"


class ServiceError(Exception):
    def __init__(self, reason="服务暂时没有可用结果。", status="invalid"):
        self.reason, self.status = reason, status
        super().__init__(status)


def online(request: Request):
    item = session(request)
    if item["mode"] != "online" or request.headers.get("X-XY-Mode") != "online":
        raise ServiceError(DENIED, "disabled")
    return item


def clean(db, raw, length=280):
    value = str(raw).strip()
    for k, secret in db.env.items():
        if secret and any(x in k for x in ("KEY", "TOKEN", "SECURITY_CODE")):
            value = value.replace(secret, "［已隐藏］")
            if k == "XY_AGENCY_TOKEN" and secret.startswith("{"):
                try:
                    for t in json.loads(secret).values():
                        if t and isinstance(t, str):
                            value = value.replace(t, "［已隐藏］")
                except (AttributeError, ValueError):
                    pass
    return value[:length]


def safe_model(name):
    return name if isinstance(name, str) and MODEL_ID.fullmatch(name) and ".." not in name else ""


def models(db, c):
    e = db.env
    return {
        "bupt": safe_model(setting(c, "primaryModel", e.get("BUPT_MODEL", ""))),
        "glm": safe_model(e.get("GLM_MODEL_FALLBACK", "glm-4-flash")),
    }


def limits(db):
    return {
        "llm": limit(db.env, "XY_DAILY_MODEL", 60),
        "amap": limit(db.env, "XY_DAILY_MAP", 120),
        "jsmap": limit(db.env, "XY_DAILY_JS", 150),
        "search": limit(db.env, "XY_DAILY_SEARCH", 10),
        "agency": limit(db.env, "XY_DAILY_AGENCY", 30),
    }


def used(c, day):
    return {
        r[0]: r[1]
        for r in c.execute(
            """SELECT CASE WHEN provider IN ('bupt','glm') THEN 'llm' ELSE provider END AS service,
        sum(units) FROM usage WHERE day=? AND env='online' GROUP BY service""",
            (day,),
        )
    }


class Gateway:
    def __init__(self, db, transport=None):
        self.db = db
        self.transport = transport
        self.lock = asyncio.Semaphore(5)

    def reserve(self, provider, kind, model, org):
        key = "llm" if provider in ("bupt", "glm") else provider
        day = today()
        id_ = token()
        with self.db.connect(write=True) as c:
            if not capabilities(c, self.db).get(provider):
                raise ServiceError(DENIED, "disabled")
            count = used(c, day).get(key, 0)
            if count >= limits(self.db)[key]:
                raise ServiceError(
                    "今天的" + PROVIDER_LABEL[provider] + "调用上限已到。可以继续用本地资料。", "cap"
                )
            c.execute(
                """INSERT INTO usage(id,day,at,env,provider,kind,model,status,units,org)
                       VALUES(?,?,?,'online',?,?,?,'started',1,?)""",
                (id_, day, now(), provider, kind, model, org),
            )
        return id_

    async def fetch(
        self,
        provider,
        kind,
        method,
        url,
        *,
        params=None,
        body=None,
        headers=None,
        model="",
        timeout=7,
        cache="",
        ttl=0,
        org="",
        raw=False,
        check=None,
        max_bytes=1500000,
    ):
        db = self.db
        if cache:
            with db.connect() as c:
                if not capabilities(c, db).get(provider):
                    raise ServiceError(DENIED, "disabled")
            hit = db.cache.get(cache)
            if hit and hit[0] > now():
                return hit[1]
        async with self.lock:
            ident = self.reserve(provider, kind, model, org)
            tick = time.monotonic()
            status, n_in, n_out = "error", 0, 0
            try:
                async with asyncio.timeout(timeout + 0.6):
                    async with (
                        httpx.AsyncClient(
                            timeout=timeout, follow_redirects=False, transport=self.transport
                        ) as client,
                        client.stream(method, url, params=params, json=body, headers=headers) as r,
                    ):
                        if r.status_code == 429:
                            raise ServiceError("接口繁忙，已保留本地结果。", "rate")
                        if r.status_code in (401, 403):
                            raise ServiceError("服务授权暂时不可用。", "auth")
                        if not 200 <= r.status_code < 300:
                            raise ServiceError("没有取得服务回执。", "http")
                        data = bytearray()
                        async for chunk in r.aiter_bytes():
                            data.extend(chunk)
                            if len(data) > max_bytes:
                                raise ServiceError("外部返回内容超过上限。", "size")
                if raw:
                    result = (bytes(data), r.headers.get("Content-Type", "application/octet-stream"))
                else:
                    result = json.loads(data)
                    if not isinstance(result, dict):
                        raise ServiceError()
                    if model:
                        usage = result.get("usage", {}) or {}
                        n_in = max(0, min(10**7, int(usage.get("prompt_tokens", 0) or 0)))
                        n_out = max(0, min(10**7, int(usage.get("completion_tokens", 0) or 0)))
                    if provider == "amap" and str(result.get("status")) != "1":
                        code = str(result.get("infocode", ""))
                        reason = {
                            "10003": "高德今日配额已用完。",
                            "10001": "高德服务授权无效。",
                            "10021": "高德请求较多，请稍后再试。",
                            "10009": "当前高德授权未覆盖这项服务。",
                            "10044": "当前高德授权尚不能使用这项服务。",
                            "10004": "高德请求过于频繁。",
                        }.get(code, "高德没有返回可用结果。")
                        raise ServiceError(
                            reason, "amap-" + (code if re.fullmatch(r"\d{5}", code) else "unknown")
                        )
                if check:
                    result = check(result)
                status = "ok"
                if cache and ttl > 0:
                    if len(db.cache) > 256:
                        db.cache.pop(next(iter(db.cache)))
                    db.cache[cache] = (now() + ttl, result)
                return result
            except (TimeoutError, httpx.TimeoutException):
                status = "timeout"
                raise ServiceError("这次等待超时，可以稍后重试。", status) from None
            except httpx.HTTPError:
                status = "network"
                raise ServiceError("暂时无法联网，先保留原来的内容。", status) from None
            except ServiceError as exc:
                status = exc.status
                raise
            except (TypeError, ValueError, KeyError, IndexError, OverflowError, AttributeError):
                status = "invalid"
                raise ServiceError("返回结果不完整，未采用。", status) from None
            finally:
                with db.connect(write=True) as c:
                    c.execute(
                        "UPDATE usage SET status=?,elapsed=?,input=?,output=? WHERE id=?",
                        (status, round((time.monotonic() - tick) * 1000), n_in, n_out, ident),
                    )
