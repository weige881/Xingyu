"""仅按明确命令运行。25 条合成输入，每条只调用指定供应商一次。"""

import argparse
import asyncio
import json
import statistics
import subprocess
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from app.assistant import VERSION, Decision, infer, mask
from app.bundles import ROOT, canonical, require, sha
from app.core import DATA_VERSION, Store, configuration, setting, today
from app.gateway import Gateway, ServiceError, clean, limits, models, used

out = ROOT / ".reports" / "lab" / "online.json"
suite = ROOT / "tests" / "lab" / "live.mjs"


def js(*args):
    return json.loads(subprocess.check_output(["node", str(suite), *args], cwd=ROOT, encoding="utf8"))


def public_record(db, hint):
    data = {k: hint[k] for k in ("action", "tags", "reply", "city", "model")}
    data["reply"] = mask(clean(db, data["reply"], 160))
    require(clean(db, canonical(data), 5000) == canonical(data), "已拦截非公开字段。")
    return data


async def run(live):
    rows = js("--inputs")
    require(len(rows) == 25, "对照次数变化，请先检查测试范围。")
    meta = {
        "version": VERSION,
        "data": DATA_VERSION,
        "day": today(),
        "model": "qwen4-35b-a3b",
        "effort": "low",
        "temperature": 0.4,
        "max_tokens": 680,
        "tool": "understand_trip",
        "test": sha(suite)[:16],
        "results": {},
    }
    if out.exists():
        log = json.loads(out.read_text("utf8"))
        if not all(meta[k] == log[k] for k in ("test", "version", "model", "effort", "data")):
            require(not live, "保留原有记录。版本已改变，请在新文件中评估。")
            print("版本变化。已有结果只适用于原评估配置。")
    else:
        log = meta
    if not live:
        print("仅检查对照输入。合成样例", len(rows), "已运行", len(log["results"]), "本次联网次数 0")
        return
    e = configuration()
    db = Store(e.get("XY_DATA_DIR") or ROOT / ".local", e)
    gw = Gateway(db)
    remaining = [r for r in rows if r["key"] not in log["results"]]
    with db.connect() as c:
        current = models(db, c)
        effort = setting(c, "effort", e.get("BUPT_EFFORT", "low"))
        require(
            current == {"bupt": meta["model"], "glm": "glm-4-flash"} and effort == "low",
            "当前模型与预先固定的对照条件不符。",
        )
        require(
            limits(db)["llm"] - used(c, today()).get("llm", 0) >= len(remaining),
            "本机调用上限不足，本次没有调用。",
        )
    out.parent.mkdir(parents=True, exist_ok=True)
    skipped = set()
    for r in remaining:
        provider = r["provider"]
        if provider in skipped:
            continue
        key = r["key"]
        op = "lab-" + key
        result = {}
        try:
            hint = await infer(
                gw, Decision(**r["input"]), selected=provider, strategy=r["strategy"], kind=op
            )
            result["hint"] = public_record(db, hint)
            result["status"] = "ok"
        except ServiceError as exc:
            result["status"] = exc.status
            if exc.status in ("auth", "disabled", "cap", "rate", "network"):
                skipped.add(provider)
        with db.connect() as c:
            record = c.execute(
                "SELECT input,output,elapsed FROM usage WHERE kind=? ORDER BY rowid DESC LIMIT 1", (op,)
            ).fetchone()
        result.update(zip(("in", "out", "ms"), record or (0, 0, 0), strict=True))
        log["results"][key] = result
        temp = out.with_suffix(".pending")
        temp.write_text(canonical(log), encoding="utf8")
        temp.replace(out)
        print(key, result["status"], result["ms"], "ms", flush=True)
    details = js("--results", str(out))
    public = {k: v for k, v in log.items() if k != "results"}
    public["rows"] = [{k: v for k, v in x.items() if k != "render"} for x in details]
    for provider in ("bupt", "glm"):
        group = [x for x in details if x.get("provider") == provider]
        if not group:
            continue
        success = [x for x in group if x["status"] == "ok"]
        print(
            provider,
            "calls",
            len(group),
            "tool",
            len(success),
            "action",
            sum(x["actionOK"] for x in success),
            "input",
            sum(x["in"] for x in group),
            "output",
            sum(x["out"] for x in group),
            "median_ms",
            statistics.median(x["ms"] for x in group),
        )
    (out.parent / "online-public.json").write_text(
        json.dumps(public, ensure_ascii=False, indent=2) + "\n", encoding="utf8", newline="\n"
    )


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--live", action="store_true", help="使用本机配置和预算，至多消耗 25 次测试调用")
    asyncio.run(run(parser.parse_args().live))
