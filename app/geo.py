"""按需获取公开地点、路线、天气与补充来源。只为已选择联网的窗口服务。"""

import asyncio
import re
from typing import Literal
from urllib.parse import urlsplit

from fastapi import APIRouter, Request, Response
from pydantic import Field

from .assistant import mask
from .core import CATALOG, CITIES, GEO, fail, missing, now, session, today
from .gateway import REST, ServiceError, clean, online
from .identity import capabilities
from .schema import Short, Strict

router = APIRouter()
CITY_CODES = {
    "北京": "010",
    "上海": "021",
    "成都": "028",
    "杭州": "0571",
    "天津": "022",
    "西安": "029",
    "苏州": "0512",
    "青岛": "0532",
    "大理": "0872",
    "桂林": "0773",
    "厦门": "0592",
    "南京": "025",
}
SEARCH_TERMS = {
    "water": "河畔公园",
    "green": "公园",
    "food": "美食街",
    "local": "老街",
    "indoor": "博物馆",
    "history": "历史建筑",
    "art": "美术馆",
    "tea": "茶馆",
    "coffee": "咖啡馆",
    "photo": "风景名胜",
    "street": "步行街",
}


def city_info(city):
    if city not in CITIES:
        fail("请从城市列表中选择目的地。")
    return CITIES[city]


def field(data, key, length=80):
    raw = data.get(key, "")
    return str(raw).strip()[:length] if isinstance(raw, (str, int, float)) else ""


def xy(raw):
    point = [float(n) for n in raw.split(",")] if isinstance(raw, str) else raw
    if len(point) != 2 or not (70 <= point[0] <= 140 and 0 <= point[1] <= 56):
        raise ServiceError("坐标超出本次服务范围。")
    return [round(n, 6) for n in point]


def points_text(points):
    return "|".join(",".join(f"{n:.6f}" for n in point) for point in points)


class Find(Strict):
    city: Short
    q: str = Field(min_length=1, max_length=42)


class Point(Strict):
    id: Short
    xy: list[float] | None = Field(default=None, min_length=2, max_length=2)


class Points(Strict):
    points: list[Point] = Field(min_length=1, max_length=40)


class Route(Strict):
    city: Short
    start: Point | None = None
    landmark: str = Field(default="", max_length=42)
    end: Point
    mode: Literal["walking", "driving", "transit", "compare"] = "compare"


class Search(Strict):
    id: Short
    topic: Literal["开放与预约", "交通与入口", "近期公告", "游览建议"] = "开放与预约"


def amap(gw, kind, path, params, **kwargs):
    return gw.fetch(
        "amap",
        kind,
        "GET",
        REST + path,
        params={**params, "key": gw.db.env.get("AMAP_KEY", ""), "output": "json"},
        **kwargs,
    )


def poi_tags(raw):
    rules = {
        "green": "公园|植物|绿道|园林|森林",
        "indoor": "博物|美术|纪念馆|图书馆|展览馆",
        "water": "湖|溪|滨水|海滨|江边|河岸|湿地|河畔",
        "tea": "茶馆|茶楼|茶社",
        "coffee": "咖啡|coffee|Coffee",
        "food": "美食|餐饮|小吃",
        "art": "美术|艺术",
        "history": "古迹|故居|历史",
        "street": "街巷|街区|步行街",
    }
    return [t for t, pat in rules.items() if re.search(pat, raw)]


async def find_places(gw, city, q, size=8):
    adcode, _ = city_info(city)
    term = mask(q.strip())
    if not term or "［隐去" in term:
        fail("请只填写公开地标或地点类别。")

    def parse(result):
        records = []
        for item in result.get("pois", []):
            ident = field(item, "id", 40)
            if not re.fullmatch("[a-zA-Z0-9_]+", ident):
                continue
            actual = field(item, "cityname")
            if actual and city not in actual and not field(item, "adcode").startswith(adcode[:4]):
                continue
            name = clean(gw.db, field(item, "name"), 70)
            address = clean(gw.db, field(item, "address", 116), 116)
            district = field(item, "adname", 32)
            if not name or not field(item, "location"):
                continue
            point = xy(item["location"])
            tags = poi_tags(field(item, "type") + name)
            records.append(
                {
                    "id": "live_" + ident,
                    "name": name,
                    "district": district,
                    "city": city,
                    "xy": point,
                    "stay": 50,
                    "budget": None,
                    "tags": tags,
                    "live": True,
                    "station": "",
                    "checked": today(),
                    "title": "高德地点 · " + (district or city),
                    "detail": address or "返回结果未提供街道地址。",
                    "risk": "位置来自本次检索。开放、预约、费用与现场环境仍待确认。停留时间为估算。",
                    "photo": None,
                    "refs": [
                        {
                            "label": "高德地图 · 地点检索",
                            "provider": "map",
                            "relation": "地点与位置",
                            "note": city + district + " · " + (address or name),
                            "url": "https://www.amap.com/place/" + ident,
                        }
                    ],
                }
            )
        return records

    common = term in (*SEARCH_TERMS.values(), "风景", "公园", "博物馆", "美食街") and size > 1
    return await amap(
        gw,
        "place",
        "/v5/place/text",
        {"region": adcode, "city_limit": "true", "keywords": term, "page_size": str(size), "page_num": "1"},
        check=parse,
        cache=("poi:" + city + term) if common else "",
        ttl=900,
    )


@router.post("/api/tools/places")
async def places(data: Find, request: Request):
    online(request)
    return {"places": await find_places(request.app.state.gateway, data.city, data.q), "date": today()}


async def convert(gw, points, city=""):
    converted = {}
    missing_ids = []
    for p in points:
        if p.id in CATALOG:
            if city and CATALOG[p.id]["city"] != city:
                fail("暂时只比较同城交通。")
            hit = gw.db.cache.get("gcj:" + p.id)
            if hit and hit[0] > now():
                converted[p.id] = hit[1]
            elif p.id not in missing_ids:
                missing_ids.append(p.id)
        elif p.id.startswith("live_") and p.xy:
            converted[p.id] = xy(p.xy)
        else:
            fail("请重新选择一个公开地点。")
    for offset in range(0, len(missing_ids), 20):
        batch = missing_ids[offset : offset + 20]
        expected_size = len(batch)

        def parse(obj, expected=expected_size):
            out = [xy(v) for v in obj["locations"].split(";")]
            if len(out) != expected:
                raise ServiceError("坐标未全部转换。")
            return out

        rows = await amap(
            gw,
            "convert",
            "/v3/assistant/coordinate/convert",
            {"coordsys": "gps", "locations": points_text([GEO[i] for i in batch])},
            check=parse,
        )
        for k, v in zip(batch, rows, strict=True):
            converted[k] = v
            gw.db.cache["gcj:" + k] = (now() + 7200, v)
    return [converted[p.id] for p in points]


@router.post("/api/tools/points")
async def positions(data: Points, request: Request):
    online(request)
    return {"points": await convert(request.app.state.gateway, data.points)}


async def directions(gw, origin, destination, city, mode, shareable=False):
    transit = mode == "transit"
    args = {
        "origin": points_text([origin]),
        "destination": points_text([destination]),
        "show_fields": "cost,polyline",
    }
    if transit:
        if city not in CITY_CODES:
            raise ServiceError("该城市暂未核对公交区号。")
        args.update(city1=CITY_CODES[city], city2=CITY_CODES[city])
    method = "transit/integrated" if transit else mode

    def parse(result):
        paths = result["route"]["transits" if transit else "paths"]
        if not paths:
            raise ServiceError("未返回可用线路。")
        route = paths[0]
        seconds = int(route.get("cost", {}).get("duration") or route.get("duration") or 0)
        distance = int(route.get("distance") or 0)
        if seconds <= 0 or distance <= 0:
            raise ServiceError("未返回完整时长。")
        detail = []
        line = []
        for step in route.get("steps", []):
            if len(detail) < 4 and field(step, "instruction"):
                detail.append(clean(gw.db, field(step, "instruction")))
            if not transit and shareable and isinstance(step.get("polyline"), str):
                line.extend(xy(p) for p in step["polyline"].split(";") if p)
        if transit:
            for seg in route.get("segments", []):
                buses = seg.get("bus", {}).get("buslines", [])
                if buses:
                    name = field(buses[0], "name").split("(")[0]
                    if name:
                        detail.append(name)
        if len(line) > 900:
            line = line[:: len(line) // 900 + 1] + [line[-1]]
        return {
            "mode": mode,
            "dist": round(distance / 1000, 2),
            "minutes": max(1, (seconds + 59) // 60),
            "hint": " → ".join(detail[:5]),
            "line": line,
            "live": True,
        }

    cache = "route:" + mode + args["origin"] + args["destination"] if shareable else ""
    return await amap(gw, mode, "/v5/direction/" + method, args, check=parse, cache=cache, ttl=300)


@router.post("/api/tools/route")
async def route(data: Route, request: Request):
    online(request)
    gw = request.app.state.gateway
    city_info(data.city)
    if data.start:
        a, b = await convert(gw, [data.start, data.end], data.city)
        origin = ""
    elif data.landmark:
        hits = await find_places(gw, data.city, data.landmark, 1)
        if not hits:
            raise ServiceError("未找到这个出发地。请改用附近的公共地标。")
        origin = hits[0]["name"]
        a = hits[0]["xy"]
        b = (await convert(gw, [data.end], data.city))[0]
    else:
        fail("需要两处公开地点才能查询交通。")
    methods = ("walking", "transit", "driving") if data.mode == "compare" else (data.mode,)

    async def option(method):
        try:
            return await directions(gw, a, b, data.city, method, bool(data.start))
        except ServiceError as e:
            return {"mode": method, "error": e.reason}

    rows = await asyncio.gather(*(option(method) for method in methods))
    return {"options": rows, "origin": origin, "at": now()}


@router.get("/api/tools/weather/{city}")
async def weather(city: Short, request: Request):
    online(request)
    adcode = city_info(city)[0]
    gw = request.app.state.gateway

    def parse(result):
        info = result["forecasts"][0]
        days = [
            {
                key: field(day, key)
                for key in ("date", "dayweather", "nightweather", "daytemp", "nighttemp", "daywind")
            }
            for day in info["casts"][:4]
            if field(day, "date") >= today()
        ]
        if not days:
            raise ServiceError("没有有效的近期预报。")
        return {"days": days, "city": field(info, "city"), "reported": field(info, "reporttime")}

    return await amap(
        gw,
        "weather",
        "/v3/weather/weatherInfo",
        {"city": adcode, "extensions": "all"},
        check=parse,
        cache="weather:" + city,
        ttl=1800,
    )


@router.post("/api/tools/search")
async def search(data: Search, request: Request):
    online(request)
    p = CATALOG.get(data.id)
    if not p:
        missing()
    gw = request.app.state.gateway
    query = p["city"] + p["district"] + " " + p["name"].split("·")[0] + " " + data.topic + " 官方"

    def parse(obj):
        sites = []
        for result in obj.get("results", [])[:5]:
            raw = field(result, "url", 750)
            u = urlsplit(raw)
            if u.scheme not in ("http", "https") or not u.hostname or u.username or u.password:
                continue
            sites.append(
                {
                    "title": clean(gw.db, field(result, "title"), 72),
                    "url": clean(gw.db, raw, 750),
                    "domain": u.hostname,
                    "official": u.hostname.endswith(".gov.cn"),
                }
            )
        return {"query": query, "sites": sites, "date": today()}

    return await gw.fetch(
        "search",
        "basic",
        "POST",
        "https://api.tavily.com/search",
        headers={"Authorization": "Bearer " + gw.db.env.get("TAVILY_API_KEY", "")},
        body={
            "query": query,
            "search_depth": "basic",
            "max_results": 4,
            "include_answer": False,
            "include_raw_content": False,
        },
        check=parse,
        cache="search:" + query,
        ttl=14400,
        timeout=9,
    )


@router.post("/api/tools/jsmap")
async def map_token(request: Request):
    item = online(request)
    db = request.app.state.db
    with db.connect() as c:
        if not capabilities(c, db)["jsmap"]:
            raise ServiceError("尚未配置或未开启在线地图。", "disabled")
    item["mapUntil"] = now() + 1800
    # JS Key 是 SDK 必需的浏览器标识。安全密钥只留在代理。
    return {"key": db.env["AMAP_JS_KEY"]}


@router.get("/_AMapService/{path:path}")
async def map_proxy(path: str, request: Request):
    item = session(request)
    if item["mode"] != "online" or item["mapUntil"] <= now():
        missing()
    # 仅允许地图画布的基础资源，搜索/路线由单独的服务端接口提供。
    if path not in {
        "v4/map/styles",
        "v3/log/init",
        "v3/assistant/coordinate/convert",
        "v3/config/district",
        "v4/blank",
        "v4/map/traffic",
    }:
        missing()
    db = request.app.state.db
    if ("key" in request.query_params and request.query_params["key"] != db.env.get("AMAP_JS_KEY")) or len(
        request.url.query
    ) > 9000:
        missing()
    args = {k: v for k, v in request.query_params.items() if k.lower() not in ("jscode", "securityjscode")}
    if "callback" in args and not re.fullmatch(r"[a-zA-Z0-9_.$]{1,110}", args["callback"]):
        missing()
    args["jscode"] = db.env.get("AMAP_JS_SECURITY_CODE", "")
    domain = "https://webapi.amap.com" if path == "v4/map/styles" else REST
    raw, media = await request.app.state.gateway.fetch(
        "jsmap", "resource", "GET", domain + "/" + path, params=args, raw=True, max_bytes=5000000
    )
    if not raw or args["jscode"].encode() in raw or "html" in media.lower():
        raise ServiceError("地图暂时不可用。")
    return Response(raw, headers={"Content-Type": media, "Cache-Control": "no-store"})
