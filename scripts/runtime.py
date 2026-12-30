"""从已锁定的本仓依赖和便携 CPython 准备 Windows 运行环境。仅供维护者使用。"""

import argparse
import importlib.metadata
import json
import os
import platform
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from app.bundles import canonical, require, safe_file, sha


def records(root):
    return {
        f.relative_to(root).as_posix(): sha(f)
        for f in sorted(root.rglob("*"))
        if f.is_file() and f != root / "runtime.json"
    }


def build(uv):
    target = ROOT / ".runtime"
    lock = sha(ROOT / "uv.lock")
    if target.exists():
        marker = json.loads((target / "runtime.json").read_text("utf8"))
        require(
            marker["lock"] == lock and marker["files"] == records(target),
            "运行环境或依赖锁有变化。请把原 .runtime 移到备份位置后重试。",
        )
        print("使用已核验的 Windows 运行环境。")
        return
    require(
        platform.system() == "Windows"
        and platform.machine().lower() in ("amd64", "x86_64")
        and sys.version_info[:2] == (3, 13),
        "请使用 64 位 Windows 的 Python 3.13 开发环境。",
    )
    source = Path(sys.base_prefix).resolve()
    require((source / "BUILD").exists(), "需要 uv 安装的独立 Windows Python。")
    deps = subprocess.check_output(
        [
            uv,
            "export",
            "--frozen",
            "--offline",
            "--no-dev",
            "--no-emit-project",
            "--no-hashes",
            "--no-annotate",
            "--no-header",
        ],
        cwd=ROOT,
        text=True,
        encoding="utf8",
    )
    libs = Path(sys.prefix) / "Lib" / "site-packages"
    with tempfile.TemporaryDirectory(prefix=".staging-runtime-", dir=ROOT) as folder:
        root = Path(folder) / "python"
        root.mkdir()
        for name in (
            "python.exe",
            "python3.dll",
            "python313.dll",
            "LICENSE.txt",
            "vcruntime140.dll",
            "vcruntime140_1.dll",
        ):
            shutil.copy2(source / name, root / name)
        shutil.copytree(
            source / "DLLs",
            root / "DLLs",
            ignore=shutil.ignore_patterns("_test*", "_ctypes_test*", "*tkinter*", "tcl*.dll", "tk*.dll"),
        )
        shutil.copytree(
            source / "Lib",
            root / "Lib",
            ignore=shutil.ignore_patterns(
                "site-packages",
                "__pycache__",
                "*.pyc",
                "ensurepip",
                "tkinter",
                "idlelib",
                "test",
                "tests",
                "turtledemo",
                "venv",
            ),
        )
        packages = {}
        for name, version in re.findall(r"^([A-Za-z0-9_.-]+)==([\w.+-]+)", deps, re.MULTILINE):
            d = importlib.metadata.distribution(name)
            require(
                d.version == version and d.files and d.locate_file("").resolve() == libs.resolve(),
                "当前虚拟环境和锁不一致，请执行 uv sync --frozen。",
            )
            packages[name] = version
            for path in d.files:
                f = Path(d.locate_file(path)).resolve()
                if (
                    not f.is_relative_to(libs.resolve())
                    or f.suffix in (".pyc", ".pyo")
                    or "__pycache__" in path.parts
                ):
                    continue
                require(safe_file(f), "运行依赖缺失。")
                dest = root / "Lib" / "site-packages" / f.relative_to(libs.resolve())
                dest.parent.mkdir(parents=True, exist_ok=True)
                shutil.copy2(f, dest)
        require(
            "uvicorn" in packages and "fastapi" in packages and "pytest" not in packages,
            "生产依赖没有正确筛选。",
        )
        subprocess.run(
            [
                root / "python.exe",
                "-I",
                "-B",
                "-c",
                "import ssl,sqlite3,argon2,fastapi,uvicorn,httpx,dotenv,certifi",
            ],
            cwd=root,
            check=True,
        )
        manifest = {
            "lock": lock,
            "python": platform.python_version(),
            "dependencies": packages,
            "files": records(root),
        }
        (root / "runtime.json").write_text(canonical(manifest), encoding="utf8")
        root.rename(target)
        print(
            "Windows x64 运行环境已就绪。",
            len(packages),
            "个生产依赖，",
            len(manifest["files"]),
            "份文件。",
        )


if __name__ == "__main__":
    a = argparse.ArgumentParser()
    a.add_argument("--uv", default=os.environ.get("UV", "uv"))
    build(a.parse_args().uv)
