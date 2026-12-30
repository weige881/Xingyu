"""写入模型以及跨资源不变量。只让可展示的字段跨过分享边界。"""

from datetime import date
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, StringConstraints, ValidationError

from .core import CATALOG, CITIES, fail, valid_id

ID = Annotated[str, StringConstraints(pattern=r"^[a-zA-Z0-9_-]{8,70}$")]
PlaceID = Annotated[str, StringConstraints(pattern=r"^[A-Za-z0-9_-]{1,90}$")]
Short = Annotated[str, StringConstraints(max_length=80)]
Move = Literal["mixed", "walking", "driving", "transit"]
Pace = Literal["自在", "慢慢来", "多逛逛"]
TAGS = {t for p in CATALOG.values() for t in p["tags"]} | {"garden", "flower", "stairs"}
MEMORY = {"city", "company", "pace", "tags"}


class Strict(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True, allow_inf_nan=False)


class Stop(Strict):
    id: PlaceID
    minutes: int = Field(ge=10, le=480)


class PublicDay(Strict):
    city: Short
    start: int = Field(ge=0, lt=1440)
    stops: list[Stop] = Field(min_length=1, max_length=8)


class Ride(Strict):
    from_id: PlaceID
    to_id: PlaceID
    mode: Literal["walking", "driving", "transit"]
    minutes: int = Field(ge=1, le=1440)
    dist: float = Field(ge=0, le=3000)
    at: int = Field(ge=0)


class Day(PublicDay):
    transfer: bool = False
    rides: list[Ride] = Field(default_factory=list, max_length=7)


class PublicPlan(Strict):
    days: list[PublicDay] = Field(min_length=1, max_length=14)
    move: Move
    pace: Pace


class Plan(PublicPlan):
    days: list[Day] = Field(min_length=1, max_length=14)
    title: str = Field(max_length=440)
    date: str = Field(max_length=10)
    version: int = Field(ge=0)
    budget: int | None = Field(ge=0, le=99999)
    company: Short
    origin: Short
    notes: list[Annotated[str, StringConstraints(max_length=240)]] = Field(max_length=15)
    manual: bool
    finishBy: int | None = Field(default=None, ge=0, lt=1440)
    limitMinutes: int | None = Field(default=None, ge=1, le=1440)


class Proposal(Strict):
    id: ID
    expires: int = Field(default=0, ge=0)
    base: int = Field(ge=1)
    plan: Plan


class Memory(Strict):
    mode: Literal["off", "auto", "confirm"]
    fields: dict = Field(max_length=4)
    pending: dict = Field(max_length=4)
    blocked: list[Short] = Field(max_length=4)
    locked: list[Short] = Field(max_length=4)
    deniedAreas: list[Short] = Field(max_length=200)


class Saved(Strict):
    id: ID
    at: int
    plan: Plan


class Live(Strict):
    live: Literal[True]
    id: Annotated[str, StringConstraints(pattern=r"^live_[A-Za-z0-9_]{1,70}$")]
    city: Short
    district: Short
    name: Short
    xy: list[float] = Field(min_length=2, max_length=2)
    title: Short
    detail: str = Field(max_length=240)
    risk: str = Field(max_length=240)
    checked: Short
    stay: int = Field(ge=10, le=300)
    budget: None = None
    tags: list[Short] = Field(max_length=20)
    refs: list[dict] = Field(max_length=2)
    photo: None = None
    station: Short = ""


class Library(Strict):
    rev: int = Field(ge=0)
    profile: Memory
    bookmarks: list[PlaceID] = Field(max_length=300)
    copies: list[Saved] = Field(max_length=80)
    live: list[Live] = Field(max_length=420)


class Chat(Strict):
    id: ID
    title: str = Field(min_length=1, max_length=80)
    time: int
    rev: int = Field(ge=0)
    turns: list[dict] = Field(max_length=100)
    cities: list[Short] = Field(max_length=32)
    facts: dict = Field(max_length=28)
    declined: list[Short] = Field(max_length=28)
    asked: list[Short] = Field(max_length=8)
    focus: str = Field(max_length=90)
    lastIds: list[PlaceID] = Field(max_length=15)
    prevFocus: str = Field(max_length=90)
    plan: Plan | None
    proposal: Proposal | None
    photoIds: list[PlaceID] = Field(max_length=9)
    photoIndex: int = Field(ge=0, le=9)
    seen: list[PlaceID] = Field(max_length=500)
    quiet: bool
    waiting: Short = ""
    live: list[Live] = Field(default_factory=list, max_length=420)


class Write(Strict):
    action: Literal["turn", "manual", "accept", "rename", "feedback", "pref", "dismiss"]
    op: ID
    chat: Chat


def places(extra):
    result = {k: p["city"] for k, p in CATALOG.items()}
    for p in extra:
        if p.city not in CITIES or not (70 <= p.xy[0] <= 140 and 0 <= p.xy[1] <= 56):
            fail("临时地点的范围无效。")
        if not set(p.tags) <= TAGS:
            fail("地点标签不在支持范围内。")
        result[p.id] = p.city
    return result


def check_plan(plan, available):
    seen = set()
    for d in plan.days:
        for stop in d.stops:
            if stop.id in seen or available.get(stop.id) != d.city:
                fail("有重复、缺失或跨区错配的站点。")
            seen.add(stop.id)
    if isinstance(plan, Plan) and plan.date:
        try:
            if date.fromisoformat(plan.date).isoformat() != plan.date:
                raise ValueError
        except ValueError:
            fail("请选择有效的日期。")


def validate_library(lib):
    available = places(lib.live)
    for p in lib.bookmarks:
        if p not in available:
            fail("没有找到收藏的地点。")
    for r in lib.copies:
        check_plan(r.plan, available)
    m = lib.profile
    if not set(m.blocked + m.locked) <= MEMORY:
        fail("画像字段超出范围。")
    for entry in (m.fields, m.pending):
        if not set(entry) <= MEMORY or set(m.blocked).intersection(entry):
            fail("画像字段超出范围，或已被拒绝。")
        for k, v in entry.items():
            if k == "tags":
                valid = (
                    isinstance(v, list)
                    and len(v) <= 20
                    and all(isinstance(t, str) and t in TAGS for t in v)
                )
            else:
                valid = (
                    isinstance(v, str)
                    and v
                    in {
                        "city": CITIES,
                        "company": ("家人", "朋友", "亲子", "独自", "两人", "长辈"),
                        "pace": ("自在", "慢慢来", "多逛逛"),
                    }[k]
                )
            if not valid:
                fail("仅保存已确认的旅行偏好。")


def validate_chat(chat):
    available = places(chat.live)
    if chat.plan:
        check_plan(chat.plan, available)
    if chat.proposal:
        if not chat.plan or chat.proposal.base != chat.plan.version:
            fail("这份预览已经失效。", 409)
        check_plan(chat.proposal.plan, available)
    for m in chat.turns:
        if not valid_id(m.get("id")) or m.get("vote", 0) not in [-1, 0, 1]:
            fail("这条消息无效。")
        for key in ("kind", "text", "reply"):
            if not isinstance(m.get(key), str) or len(m[key]) > 4500:
                fail("对话文本格式有误或过长。")
        if not isinstance(m.get("ids", []), list) or any(
            not isinstance(i, str) or i not in available for i in m.get("ids", [])
        ):
            fail("有查不到的地点。")
        if m.get("plan"):
            try:
                check_plan(Plan.model_validate(m["plan"]), available)
            except ValidationError:
                fail("历史路线格式无效。")
    if any(
        not isinstance(k, str)
        or len(k) > 40
        or not isinstance(v, (str, int, list, bool))
        and not (k == "radius" and isinstance(v, float) and 0 < v <= 200)
        for k, v in chat.facts.items()
    ):
        fail("本次想法中有格式错误。")
    if set(chat.facts) - {
        "city",
        "origin",
        "company",
        "pace",
        "days",
        "date",
        "budget",
        "start",
        "limitMinutes",
        "finishBy",
        "move",
        "half",
        "tags",
        "radius",
        "walkLimit",
        "blockTags",
        "extra",
        "exclude",
    }:
        fail("请勿保存临时定位数据。")
    for field in ("tags", "blockTags", "exclude"):
        arr = chat.facts.get(field, [])
        if not isinstance(arr, list) or not all(isinstance(i, str) for i in arr):
            fail("偏好内容无效。")
