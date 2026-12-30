"""仅处理静态资料。构建与资料更新共用同一套校验和渲染逻辑，不需要联网。"""

import base64
import collections
import hashlib
import json
import math
import re
from datetime import date
from pathlib import Path
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parents[1]
DATA = ("catalog", "geo", "cities", "credits", "maps", "rail", "stations")
UPDATABLE = ("catalog", "geo", "cities")
OFFLINE = "行遇-离线体验.html"
DATA_FILES = tuple(f"data/{name}.json" for name in DATA)
SAFE_ID = re.compile(r"[a-z0-9_-]{1,64}")
CAP = 6 * 1024 * 1024
PROVIDERS = {"official", "trip", "advisor", "map", "reference", "editorial"}
REQUIRED = {
    "id",
    "city",
    "district",
    "name",
    "tags",
    "title",
    "aliases",
    "stay",
    "budget",
    "photo",
    "refs",
    "risk",
    "window",
    "checked",
    "detail",
}
OPTIONAL = {"tip", "station", "scores", "basic", "surrounding"}


def require(ok, message):
    if not ok:
        raise ValueError(message)


def safe_file(path):
    return path.is_file() and not path.is_symlink() and not path.is_junction()


def unique_keys(items):
    result = {}
    for key, value in items:
        require(
            key not in ("__proto__", "prototype", "constructor") and key not in result,
            "不支持重复或保留字段。",
        )
        result[key] = value
    return result


def read_json(path):
    require(safe_file(path) and path.stat().st_size < CAP, "资料缺失、过大或类型不对。")
    return json.loads(path.read_text("utf-8-sig"), object_pairs_hook=unique_keys)


def read_catalog(root):
    return {k: read_json(root / "data" / (k + ".json")) for k in DATA}


def canonical(data):
    return json.dumps(data, ensure_ascii=False, separators=(",", ":"), allow_nan=False)


def edition(data):
    return "CN-" + hashlib.sha256(canonical(data).encode("utf8")).hexdigest()[:12]


def sha(path):
    with path.open("rb") as f:
        return hashlib.file_digest(f, "sha256").hexdigest()


def string(s, length=2000):
    return isinstance(s, str) and s.strip() and len(s) <= length and not re.search(r"[<>\x00-\x08]", s)


def link(s):
    if not string(s, 3072):
        return False
    u = urlsplit(s)
    return u.scheme in ("https", "http") and u.hostname and not u.username and not u.password


def point(xy):
    return isinstance(xy, list) and len(xy) == 2 and 73 < xy[0] < 136 and 18 < xy[1] < 55


def place(p, data):
    require(REQUIRED <= p.keys() <= REQUIRED | OPTIONAL, "地点字段不符合资料规范。")
    require(SAFE_ID.fullmatch(p["id"]) and not p["id"].startswith("live_"), "地点标识无效。")
    require(p["city"] in data["cities"] and point(data["geo"][p["id"]]), "地点缺少所属城市或坐标。")
    require(all(string(p[k]) for k in ("name", "title", "district", "risk", "detail")), "地点缺少说明。")
    require(all(string(p[k]) for k in ("tip", "station") if k in p), "出行提示应为文本。")
    require(isinstance(p["aliases"], list) and all(string(a, 128) for a in p["aliases"]), "别名无效。")
    require(
        isinstance(p["tags"], list) and p["tags"] and all(SAFE_ID.fullmatch(a) for a in p["tags"]),
        "标签无效。",
    )
    require(
        type(p["stay"]) is int
        and 0 < p["stay"] <= 480
        and len(p["window"]) == 2
        and all(type(n) is int for n in p["window"])
        and 0 <= p["window"][0] < p["window"][1] <= 1440,
        "游玩时段无效。",
    )
    require(
        p["budget"] is None or type(p["budget"]) in (float, int) and 0 <= p["budget"] < 100000, "预算无效。"
    )
    require(p["photo"] is None or p["photo"] in data["credits"], "照片无授权记录。")
    date.fromisoformat(p["checked"])
    require(p["refs"] and isinstance(p["refs"], list), "需要可核对的地点资料。")
    for ref in p["refs"]:
        require(
            link(ref["url"])
            and ref["provider"] in PROVIDERS
            and all(string(ref[k]) for k in ("note", "relation", "label")),
            "来源或对应关系不完整。",
        )
        require(
            set(ref) <= {"url", "provider", "note", "relation", "label", "rating"}
            and 0 <= ref.get("rating", 0) <= 5,
            "资料字段无效。",
        )
    if p.get("scores"):
        require(not p.get("surrounding") and string(p["scores"]["scope"]), "附近地点不能继承评分。")
        for score in p["scores"]["scores"]:
            require(
                score["provider"] in PROVIDERS
                and link(score["url"])
                and 0 <= score["score"] <= 5
                and type(score["count"]) is int
                and score["count"] >= 0,
                "评分格式无效。",
            )


def check_data(data, assets, previous=None):
    """只有整批验证通过才允许渲染。城市版只接收文本与坐标，不能替换程序和二进制资源。"""
    counts = collections.Counter()
    local = collections.Counter()
    tracked, entities = {}, set()
    for city, (code, region) in data["cities"].items():
        require(string(city, 55) and re.fullmatch(r"\d{6}", code) and string(region, 55), "城市索引无效。")
    for p in data["catalog"]:
        place(p, data)
        entity = (p["city"], p["district"], p["name"])
        require(p["id"] not in tracked and entity not in entities, "存在重复地点。")
        tracked[p["id"]] = entity
        entities.add(entity)
        counts[p["city"]] += 1
        local[p["city"]] += "local" in p["tags"]
    require(tracked.keys() == data["geo"].keys(), "地点与坐标不一致。")
    for city in ("北京", "成都", "上海"):
        require(counts[city] >= 30 and local[city] >= 10, "重点城市覆盖不足。")
    if previous:
        for p in previous["catalog"]:
            require(
                tracked.get(p["id"]) == (p["city"], p["district"], p["name"]),
                "不能删除或重新指派已有地点标识。",
            )
        require(previous["cities"].keys() <= data["cities"].keys(), "不能移除已有目的地。")
    for k, v in data["credits"].items():
        require(SAFE_ID.fullmatch(k) and safe_file(assets / "photo" / (k + ".webp")), "缺少照片。")
        require(
            v["artist"]
            and v["terms"].startswith("https://creativecommons.org/")
            and v["license"].startswith("CC")
            and link(v["source"]),
            "缺少图片授权。",
        )
    for city, v in data["maps"].items():
        require(
            city in data["cities"]
            and re.fullmatch(r"map-[a-z0-9-]+\.webp", v["src"])
            and safe_file(assets / v["src"])
            and all(math.isfinite(v[k]) for k in ("n", "x", "y", "km", "z")),
            "底图资料错误。",
        )
    require(
        all(point(x) for x in data["stations"].values())
        and all(link(x["url"]) for x in data["rail"]["sources"]),
        "交通资料错误。",
    )
    return counts, local


def asset_names(data):
    return sorted(
        [
            "display.ttf",
            "noto-sans-sc.woff2",
            *(v["src"] for v in data["maps"].values()),
            *(f"photo/{k}.webp" for k in data["credits"]),
        ]
    )


def catalog_js(data):
    raw = canonical(data).replace("<", "\\u003c")
    return "window.__XY_DATA__=JSON.parse(" + canonical(raw) + ");\n"


STYLE = '<link rel="stylesheet" href="/assets/styles.css">'
SCRIPT = '<script src="/assets/site.js" defer></script>'
ENTRIES = '<script src="/assets/catalog.js" defer></script>'
POLICY = """<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; img-src data: blob:; font-src data:; connect-src 'none'; base-uri 'none'; form-action 'none'">"""


def render(root, quick=False):
    """可移植目录也能在资料更新后直接重建独立网页。"""
    data = read_catalog(root)
    dist = root / "dist"
    assets = dist / "assets"
    check_data(data, assets)
    catalog = catalog_js(data)
    (assets / "catalog.js").write_text(catalog, encoding="utf8", newline="\n")
    if quick:
        return
    html = (dist / "index.html").read_text("utf8")
    css = (assets / "styles.css").read_text("utf8")
    js = (assets / "site.js").read_text("utf8")
    require(
        all(s in html for s in (ENTRIES, SCRIPT, STYLE, "<!-- offline-policy -->", "</body>")),
        "网页模板缺少构建标记。",
    )
    pictures = {}
    for f in asset_names(data):
        payload = base64.b64encode((assets / f).read_bytes()).decode("ascii")
        if f.endswith(".webp"):
            pictures[f] = "data:image/webp;base64," + payload
        else:
            css = css.replace("/assets/" + f, "data:font/" + f.split(".")[-1] + ";base64," + payload)
    js = re.sub(r"</script", lambda m: "<\\/" + m[0][2:], js, flags=re.IGNORECASE)
    packed = "window.__XY_PACK__=" + canonical(pictures) + ";\n" + catalog + js
    single = html.replace(STYLE, "<style>" + css + "</style>").replace(ENTRIES, "").replace(SCRIPT, "")
    single = single.replace("<!-- offline-policy -->", POLICY).replace(
        "</body>", "<script>" + packed + "</script></body>"
    )
    require(
        not re.search(r"""<script[^>]*\bsrc=|<link[^>]+href="/|url\(\s*["']?/assets/""", single)
        and "data:font/ttf" in single,
        "发现离线依赖未内联。",
    )
    (root / OFFLINE).write_text(single, encoding="utf8", newline="\n")
