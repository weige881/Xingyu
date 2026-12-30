"""依据白名单生成干净的 Windows ZIP，排除账号、密钥、临时报告和本机配置。"""

import argparse
import re
import subprocess
import sys
import tempfile
import zipfile
from pathlib import Path

from dotenv import dotenv_values

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from app.bundles import ROOT, require, sha
from app.core import VERSION
from app.maintenance import META, check, runtime_files, snapshot


def scan(root, names):
    def values(path):
        return [
            v.encode("utf8")
            for k, v in dotenv_values(path, interpolate=False).items()
            if v and re.search(r"(?:KEY|TOKEN|SECRET|SECURITY_CODE|PASSWORD)$", k)
        ]

    require(not values(ROOT / ".env.example"), "配置模板中需要保留空值。")
    sensitive = values(ROOT / ".env")
    for name in names:
        file = root / name
        require(file.name == ".env.example" or not file.name.startswith(".env"), "存在本机配置。")
        require(
            not any(
                part
                in (
                    ".local",
                    ".reports",
                    ".venv",
                    ".snapshots",
                    "private",
                    "node_modules",
                    ".git",
                    "__pycache__",
                )
                for part in Path(name).parts
            )
            and file.suffix.lower() not in (".sqlite3", ".log", ".db", ".pyc", ".pyo"),
            "存在私人文件或缓存。",
        )
        content = file.read_bytes()
        require(not any(x in content for x in sensitive), "内容检查未通过，已停止打包。")
    print("通过敏感内容检查。", len(names), "份文件。", flush=True)


def source_check():
    names = (
        subprocess.check_output(["git", "ls-files", "-z"], cwd=ROOT).decode("utf8").rstrip("\0").split("\0")
    )
    scan(ROOT, names)


def package(dest):
    source_check()
    runtime_files(ROOT, verify=True)
    dest = Path(dest).resolve()
    require(not dest.exists(), "文件已经存在，请使用不同包名。")
    dest.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix=".staging-release-", dir=dest.parent) as w:
        tmp = Path(w)
        root = tmp / "Xingyu"
        m = snapshot(ROOT, root)
        require(check(root, "application") == m, "包清单不完整。")
        names = sorted([*m["files"], META])
        scan(root, names)
        archive = tmp / "release.zip"
        with zipfile.ZipFile(archive, "x", compression=zipfile.ZIP_DEFLATED, compresslevel=6) as z:
            for name in names:
                z.write(root / name, arcname="Xingyu/" + name)
        with zipfile.ZipFile(archive, "r") as z:
            require(z.testzip() is None and len(z.namelist()) == len(names), "压缩包不完整。")
        archive.rename(dest)
    print(dest.name, VERSION, m["data"], round(dest.stat().st_size / 1048576, 1), "MiB", flush=True)
    digest = sha(dest)
    dest.with_suffix(".zip.sha256").write_text(digest + "  " + dest.name + "\n", encoding="utf8")
    return dest


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("out", nargs="?", default=ROOT / "releases" / f"行遇-{VERSION}-Windows-x64.zip")
    parser.add_argument("--check", action="store_true")
    a = parser.parse_args()
    if a.check:
        source_check()
    else:
        package(a.out)
