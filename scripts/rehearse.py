"""在全新目录验收可携带包、升级与还原。仅限本项目自己生成的可信 ZIP。"""

import argparse
import os
import secrets
import socket
import sqlite3
import subprocess
import sys
import tempfile
import time
import zipfile
from contextlib import contextmanager
from pathlib import Path

import httpx

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from app.bundles import OFFLINE, canonical, read_catalog, require, sha
from app.maintenance import META, PRIVATE, check, export_pack, install, restore, snapshot

ENV = {
    k: v
    for k, v in os.environ.items()
    if not k.startswith(("XY_", "BUPT_", "AMAP_", "TAVILY_", "GLM_", "PYTHON", "VIRTUAL_ENV"))
}
ENV["PATH"] = str(Path(os.environ["SystemRoot"]) / "System32") + ";" + os.environ["SystemRoot"]


def step(msg):
    print("OK", msg, flush=True)


@contextmanager
def running(root):
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        port = sock.getsockname()[1]
    cmd = [
        root / ".runtime/python.exe",
        "-I",
        "-B",
        "-X",
        "utf8",
        "launcher.py",
        "start",
        "--port",
        str(port),
        "--no-browser",
    ]
    proc = subprocess.Popen(
        cmd,
        cwd=root,
        env=ENV,
        creationflags=subprocess.CREATE_NO_WINDOW,
        stdout=subprocess.DEVNULL,
        stdin=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    try:
        with httpx.Client(
            base_url=f"http://127.0.0.1:{port}", headers={"X-Xingyu": "1"}, timeout=3, trust_env=False
        ) as c:
            for _ in range(120):
                require(proc.poll() is None, "本机服务启动失败。")
                try:
                    if c.get("/api/health").json().get("ready"):
                        break
                except httpx.TransportError:
                    pass
                time.sleep(0.3)
            else:
                raise RuntimeError("未按时就绪。")
            state = c.get("/api/bootstrap").json()
            require(
                not any(state["caps"].values()) and state["mode"] == "local", "冷启动环境混入外部服务。"
            )
            c.headers["X-XY-Channel"] = state["channel"]
            for url in (
                "/",
                "/staff",
                "/admin",
                "/assets/site.js",
                "/assets/catalog.js",
                "/assets/styles.css",
            ):
                require(c.get(url).is_success, "网页资源不完整。")
            for url in ("/.env", "/.env.example", "/.local/xingyu.sqlite3", "/app/core.py"):
                require(c.get(url).status_code == 404, "私人目录不可作为静态资源。")
            yield c, port
    finally:
        proc.terminate()
        proc.wait(timeout=12)


def refuse(fn):
    try:
        fn()
    except (RuntimeError, ValueError, KeyError, sqlite3.Error):
        return
    raise RuntimeError("预期被阻止的操作意外成功。")


def exercise(archive):
    require(
        archive.is_file()
        and sha(archive) == archive.with_suffix(".zip.sha256").read_text("utf8").split()[0],
        "压缩包校验失败。",
    )
    with tempfile.TemporaryDirectory(prefix="XY-") as tmp:
        d = Path(tmp).resolve()
        extracted = d / "新 电脑"
        with zipfile.ZipFile(archive) as z:
            require(
                all(
                    name.startswith("Xingyu/") and ".." not in name and ":" not in name
                    for name in z.namelist()
                ),
                "请只验收本项目生成的原始包。",
            )
            z.extractall(extracted)
        root = extracted / "Xingyu"
        old = check(root, "application")
        require(
            not any((root / name).exists() for name in (".env", ".local", ".venv", "node_modules")),
            "不是干净目录。",
        )
        step("解压至中文及空格路径，验证全部文件")
        auth = {"name": "恢复演练", "password": secrets.token_urlsafe(18)}
        backup = d / "私有备份"
        db = root / ".local/xingyu.sqlite3"
        with running(root) as (c, port):
            second = subprocess.run(
                [str(root / "一键启动.cmd"), "--port", str(port), "--no-browser"],
                cwd=root,
                env=ENV,
                stdin=subprocess.DEVNULL,
                capture_output=True,
                check=False,
                timeout=28,
                creationflags=subprocess.CREATE_NO_WINDOW,
            )
            require(
                second.returncode == 0 and "已在运行" in second.stdout.decode("utf8", "replace"),
                "第二次启动未正确复用。",
            )
            require(c.post("/api/auth/register", json=auth).is_success, "注册失败。")
            step("隐藏系统开发工具启动，双击入口复用，空白环境注册成功")
            snapshot(root, backup, db)
        require((backup / PRIVATE).is_file() and not (backup / ".env").exists(), "私有备份范围错误。")
        step("在线 SQLite 一致性备份，无服务凭证")
        input_dir, valid, changed, invalid, broken = [
            d / name for name in ("数据输入", "新数据", "新版", "无效数据", "错误版本")
        ]
        export_pack(root, input_dir)
        require(not install(root, input_dir, changed, db) and not changed.exists(), "相同版本应直接跳过。")
        catalog = read_catalog(root)["catalog"]
        first = catalog[0]["title"]
        catalog[0]["title"] = "回归样例 · 仅在新版本中出现"
        (input_dir / "catalog.json").write_text(canonical(catalog), encoding="utf8")
        export_pack(root, valid, input_dir)
        catalog.append(catalog[0])
        (input_dir / "catalog.json").write_text(canonical(catalog), encoding="utf8")
        refuse(lambda: export_pack(root, invalid, input_dir))
        refuse(lambda: install(root, input_dir, broken, db))
        require(
            not invalid.exists()
            and not broken.exists()
            and read_catalog(root)["catalog"][0]["title"] == first,
            "失败批次写入了目标目录。",
        )
        step("重复数据、无效包和完整性错误均未改变原版本")
        require(
            install(root, valid, changed, db) and not install(root, valid, changed, db),
            "重复安装没有跳过。",
        )
        new = check(changed, "application")
        require(
            new["data"] != old["data"] and catalog[0]["title"] in (changed / OFFLINE).read_text("utf8"),
            "新旧版本未分离。",
        )
        with running(changed) as (c, _):
            require(
                c.get("/api/health").json()["data"] == new["data"]
                and c.post("/api/auth/login", json=auth).is_success,
                "新版本账号或地点资料不可用。",
            )
        step("新版本可独立使用，前后端及离线文件同版，原账号可登录")
        target = d / "还原版"
        restore(backup, target)
        require(
            check(target)["data"] == old["data"] and sha(target / OFFLINE) == sha(root / OFFLINE),
            "旧版本未还原。",
        )
        with running(target) as (c, _):
            require(c.post("/api/auth/login", json=auth).is_success, "还原后无法登录。")
            require(first in c.get("/assets/catalog.js").text, "未恢复旧资料。")
            refuse(lambda: install(target, input_dir, broken, target / ".local/xingyu.sqlite3"))
            require(c.get("/api/health").json()["data"] == old["data"], "失败后旧服务不可用。")
        (backup / PRIVATE).write_bytes(b"invalid")
        refuse(lambda: restore(backup, d / "fail"))
        require(not (d / "fail").exists() and (target / META).is_file(), "错误备份未被拒绝。")
        step("还原原应用及数据，重新登录并复测无效包，损坏备份被拒绝")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("archive", type=Path)
    exercise(parser.parse_args().archive.resolve())
