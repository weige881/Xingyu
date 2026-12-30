"""从本仓独立的人工场景和地点资料构建离线验收工具，禁止复制任何测试成绩。"""

import csv
import hashlib
import json
import sys
from collections import Counter
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from app.bundles import ROOT, check_data, edition, read_catalog

SRC = ROOT / "tests" / "qa"
DEST = ROOT / "docs" / "验收"
DEVICES = ("桌面", "手机")
GROUPS = [
    "快速通路",
    "首页与输入",
    "倾听与出游",
    "本次想法",
    "探索与证据",
    "北京地点",
    "约束与时间",
    "路线编辑",
    "身份与保存",
    "偏好与反馈",
    "文旅授权",
    "机构发布",
    "策略与盲评",
    "情境试聊",
    "在线服务",
    "设备与无网",
    "隐私与现场",
    "口语理解",
    "交通与来源",
    "转场追问",
    "新版专项",
]
HEADERS = ["编号", "迁移", "范围", "优先级", "建议环境", "检查项", "操作与输入", "期望结果"]
FIELDS = ["结果", "实际环境", "设备与浏览器", "实际表现", "证据编号", "更新时间"]
STATES = ["未测", "通过", "未通过", "受阻", "待复测", "复测通过", "不适用"]


def safe(val):
    raw = str(val)
    return "'" + raw if raw.lstrip().startswith(("=", "+", "-", "@")) else raw


def emit(name, rows):
    with (DEST / (name + ".csv")).open("w", newline="", encoding="utf-8-sig") as f:
        writer = csv.writer(f, quoting=csv.QUOTE_ALL, lineterminator="\n")
        for row in rows:
            writer.writerow([safe(x) for x in row])


def build():
    DEST.mkdir(parents=True, exist_ok=True)
    version = json.loads((ROOT / "package.json").read_text(encoding="utf8"))["version"]
    data = read_catalog(ROOT)
    check_data(data, ROOT / "web" / "public" / "assets")
    tag = edition(data)
    with (SRC / "scenarios.tsv").open(encoding="utf8", newline="") as f:
        head, *rows = list(csv.reader(f, delimiter="\t"))
    assert head == HEADERS
    count = [14, 14, 25, 13, 16, 38, 14, 20, 12, 17, 19, 13, 10, 24, 11, 12, 7, 13, 28, 12]
    names = dict(zip("ABCDEFGHIJKLMNOPQRSTX", GROUPS, strict=True))
    legacy = [f"{chr(65 + j)}{i:02}" for j, n in enumerate(count) for i in range(1, n + 1)]
    assert [row[0] for row in rows[:332]] == legacy
    assert [row[0] for row in rows[332:]] == [f"X{i:03}" for i in range(1, len(rows) - 331)]
    for row in rows:
        assert len(row) == len(head) and all(s.strip() for s in row), row[0]
        assert row[3] in ("P0", "P1", "P2") and row[1] in (
            "沿用",
            "重写",
            "仅旧版适用",
            "新版本缺口",
            "新增",
        )
        assert (row[1] == "新增") == row[0].startswith("X")
    assert {r[2] for r in rows} == {"E00", *[f"P{i:02}" for i in range(1, 25)]}
    cases = [
        ["版本", "资料版本", *head, *[device + " · " + field for device in DEVICES for field in FIELDS]]
    ]
    for row in rows:
        state = "不适用" if row[1] == "仅旧版适用" else "未测"
        cases.append([version, tag, *row, *([state, "", "", "", "", ""] * 2)])
    emit("人工测试", cases)
    locations = [
        [
            "资料版本",
            "地点ID",
            "城市",
            "区县",
            "地点",
            "常用别名",
            "日常去处",
            "经度",
            "纬度",
            "建议分钟",
            "地点预留元",
            "核验日期",
            "注意事项",
            "依据与对象",
            "原始链接",
            "实景作者",
            "许可",
            "素材页",
            "许可条款",
            "人工结论",
            "备注与证据",
        ]
    ]
    for p in data["catalog"]:
        c = data["credits"].get(p["photo"], {}) if p.get("photo") else {}
        locations.append(
            [
                tag,
                p["id"],
                p["city"],
                p["district"],
                p["name"],
                " / ".join(p.get("aliases", [])),
                "是" if "local" in p["tags"] else "否",
                *data["geo"][p["id"]],
                p["stay"],
                p["budget"] if p["budget"] is not None else "待核",
                p["checked"],
                p["risk"],
                "\n".join(f"{r['label']} · {r['relation']}" for r in p["refs"]),
                "\n".join(r["url"] for r in p["refs"]),
                c.get("artist", "无实景"),
                c.get("license", ""),
                c.get("source", ""),
                c.get("terms", ""),
                "未测",
                "",
            ]
        )
    emit("地点核验", locations)
    content = json.dumps(rows, separators=(",", ":"), ensure_ascii=False)
    bundle = {
        "version": version,
        "data": tag,
        "names": names,
        "headers": head,
        "cases": rows,
        "fields": FIELDS,
        "devices": DEVICES,
        "states": STATES,
        "hash": hashlib.sha256(content.encode()).hexdigest()[:12],
    }
    template = (SRC / "checklist.template.html").read_text(encoding="utf8")
    assert template.count("/*CASE_DATA*/null") == 1
    payload = json.dumps(bundle, separators=(",", ":"), ensure_ascii=False).replace("<", "\\u003C")
    (DEST / "人工测试.html").write_text(
        template.replace("/*CASE_DATA*/null", payload), encoding="utf8", newline="\n"
    )
    print(
        tag,
        len(rows),
        "cases",
        Counter(row[1] for row in rows),
        len(locations) - 1,
        "places / no human marks",
    )


if __name__ == "__main__":
    build()
