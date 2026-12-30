"""本机版本与恢复工具。资料只认固定字段的 JSON，安装和还原都创建新目录。"""

import argparse
import shutil
import sqlite3
import tempfile
from contextlib import closing, contextmanager
from datetime import datetime
from pathlib import Path

from .bundles import (
    DATA_FILES,
    OFFLINE,
    ROOT,
    UPDATABLE,
    asset_names,
    canonical,
    catalog_js,
    check_data,
    edition,
    read_catalog,
    read_json,
    render,
    require,
    safe_file,
    sha,
)
from .core import VERSION, configuration

META = "行遇版本.json"
PRIVATE = "private/xingyu.sqlite3"
COMMANDS = ["run.cmd", "一键启动.cmd", "备份本机数据.cmd", "设置管理员.cmd"]
PROGRAM = (
    "__init__",
    "__main__",
    "admin",
    "agency",
    "api",
    "assistant",
    "bundles",
    "core",
    "gateway",
    "geo",
    "identity",
    "maintenance",
    "manage",
    "schema",
    "trips",
)
EXTRA = (
    "docs/验收/人工测试.html",
    "docs/验收/人工测试.csv",
    "docs/验收/对话盲评.html",
    "docs/验收/地点核验.csv",
    "docs/验收/策略/筛选记录.md",
    *(
        f"docs/验收/策略/{name}.json"
        for name in (
            "first",
            "second",
            "third",
            "fourth",
            "online",
            "holdout",
            "holdout-retest",
            "unseen",
        )
    ),
)
PUBLIC = [
    "launcher.py",
    "使用说明.txt",
    ".env.example",
    *COMMANDS,
    *DATA_FILES,
    OFFLINE,
    "dist/index.html",
    "dist/assets/catalog.js",
    "dist/assets/site.js",
    "dist/assets/styles.css",
    *(f"app/{k}.py" for k in PROGRAM),
    *(
        f"provenance/{f}"
        for f in (
            "README.md",
            "OFL-sans.txt",
            "OFL-serif.txt",
            "city-LICENSE.txt",
            "fflate-LICENSE.txt",
            "lucide-LICENSE.txt",
        )
    ),
]
PACK = "资料包.json"


@contextmanager
def new_directory(target):
    target = Path(target).resolve()
    require(not target.exists(), "目标已存在，请指定新目录。没有覆盖已有内容。")
    target.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix=".staging-", dir=target.parent) as t:
        pending = Path(t) / "next"
        pending.mkdir()
        yield pending
        require(not target.exists(), "目标已存在。")
        pending.rename(target)


def locate(root, name):
    file = root / name
    require(
        safe_file(file)
        and file.resolve().is_relative_to(root.resolve())
        and not any(
            p.is_symlink() or p.is_junction() for p in file.parents if p != root and p.is_relative_to(root)
        ),
        "文件缺失或路径超出版本范围。",
    )
    return file


def copy(root, destination, files):
    created = set()
    for filename in sorted(files):
        f = locate(root, filename)
        target = destination / filename
        require(target.resolve().is_relative_to(destination.resolve()), "目标路径无效。")
        if target.parent not in created:
            target.parent.mkdir(parents=True, exist_ok=True)
            created.add(target.parent)
        shutil.copyfile(f, target)


def runtime_files(root, verify=False):
    info = read_json(root / ".runtime/runtime.json")
    names = {".runtime/runtime.json"}
    for name, digest in info["files"].items():
        require(
            not Path(name).is_absolute()
            and ".." not in Path(name).parts
            and name.replace("\\", "/") == name
            and ":" not in name
            and not any(s.casefold().startswith((".env", ".local")) for s in Path(name).parts),
            "运行环境索引不完整。",
        )
        if verify:
            require(sha(locate(root / ".runtime", name)) == digest, "运行环境有变化，请重新准备本机包。")
        names.add(".runtime/" + name)
    require(".runtime/python.exe" in names and ".runtime/LICENSE.txt" in names, "缺少独立运行环境。")
    return names


def public_files(root):
    data = read_catalog(root)
    check_data(data, root / "dist/assets")
    return {
        *PUBLIC,
        *("dist/assets/" + s for s in asset_names(data)),
        *runtime_files(root),
        *(s for s in EXTRA if (root / s).is_file()),
    }


def check_db(path):
    with closing(sqlite3.connect(path.as_uri() + "?mode=ro&immutable=1", uri=True)) as conn:
        require(
            conn.execute("PRAGMA quick_check").fetchall() == [("ok",)]
            and conn.execute("PRAGMA user_version").fetchone()[0] == 1
            and not conn.execute("PRAGMA foreign_key_check").fetchone(),
            "备份数据版本或完整性不符合要求。",
        )
        conn.execute("SELECT id FROM users LIMIT 1")


def save_db(src, dest):
    if not src.is_file():
        return False
    dest.parent.mkdir(parents=True, exist_ok=True)
    with (
        closing(sqlite3.connect(src.as_uri() + "?mode=ro", uri=True)) as old,
        closing(sqlite3.connect(dest)) as new,
    ):
        old.backup(new)
        new.execute("PRAGMA journal_mode=DELETE")
    check_db(dest)
    return True


def manifest(root, kind):
    data = read_catalog(root)
    names = public_files(root)
    if kind == "backup" and (root / PRIVATE).exists():
        names.add(PRIVATE)
    files = {f: sha(root / f) for f in sorted(names)}
    content = {"format": 1, "kind": kind, "application": VERSION, "data": edition(data), "files": files}
    (root / META).write_text(canonical(content), encoding="utf8")
    return content


def check(root, kind=None):
    info = read_json(root / META)
    require(
        info["format"] == 1
        and info["kind"] in ("backup", "application")
        and (kind is None or info["kind"] == kind),
        "不匹配的备份或应用版本。",
    )
    data = read_catalog(root)
    require(
        edition(data) == info["data"]
        and (root / "dist/assets/catalog.js").read_text("utf8") == catalog_js(data),
        "前后端城市数据版本不一致。",
    )
    expected = public_files(root)
    if PRIVATE in info["files"]:
        require(info["kind"] == "backup", "便携包不允许带个人数据。")
        expected.add(PRIVATE)
        check_db((root / PRIVATE).resolve())
    require(expected == set(info["files"]), "清单与应用内容不一致。")
    for file in expected:
        require(sha(locate(root, file)) == info["files"][file], "版本文件不完整或已改动，请保留原件。")
    return info


def snapshot(root, target, database=None):
    """database=None 构建空白发布包。提供路径则为仅供本机恢复的私有备份。"""
    with new_directory(target) as dest:
        copy(root, dest, public_files(root))
        if database is not None:
            save_db(database, dest / PRIVATE)
        status = manifest(dest, "backup" if database is not None else "application")
        require(
            (dest / "dist/assets/catalog.js").read_text("utf8") == catalog_js(read_catalog(dest)),
            "资料版本不一致，已保留原目录。",
        )
    return status


def restore(source, target):
    info = check(source, "backup")
    with new_directory(target) as dest:
        copy(source, dest, public_files(source))
        if PRIVATE in info["files"]:
            save_db((source / PRIVATE).resolve(), dest / ".local/xingyu.sqlite3")
        info = manifest(dest, "application")
    return info


def export_pack(root, dest, inputs=None):
    data = read_catalog(root)
    next_data = {**data}
    if inputs is not None:
        for k in UPDATABLE:
            next_data[k] = read_json(inputs / (k + ".json"))
    check_data(next_data, root / "dist/assets", previous=data)
    with new_directory(dest) as temp:
        for k in UPDATABLE:
            (temp / (k + ".json")).write_text(canonical(next_data[k]), encoding="utf8")
        meta = {
            "format": 1,
            "edition": edition(next_data),
            "files": {k + ".json": sha(temp / (k + ".json")) for k in UPDATABLE},
        }
        (temp / PACK).write_text(canonical(meta), encoding="utf8")
    return meta["edition"]


def incoming(root, source):
    names = {k + ".json" for k in UPDATABLE}
    require({f.name for f in source.iterdir()} == names | {PACK}, "资料包只能含三份 JSON 和一份校验清单。")
    info = read_json(source / PACK)
    require(info["format"] == 1 and info["files"].keys() == names, "资料包版本不兼容。")
    current = read_catalog(root)
    result = {**current}
    for k in UPDATABLE:
        p = locate(source, k + ".json")
        require(sha(p) == info["files"][p.name], "校验失败，请重新生成资料包。")
        result[k] = read_json(p)
    check_data(result, root / "dist/assets", previous=current)
    require(edition(result) == info["edition"], "资料包与本机照片、底图或交通版本不匹配。")
    return result


def install(root, source, target, database):
    data = incoming(root, source)
    code = edition(data)
    if code == edition(read_catalog(root)):
        return False
    if target.exists():
        require(check(target, "application")["data"] == code, "目标已有另一版本，请重新选择。")
        return False
    with new_directory(target) as dest:
        copy(root, dest, public_files(root))
        for k in UPDATABLE:
            (dest / "data" / (k + ".json")).write_text(canonical(data[k]), encoding="utf8")
        render(dest)
        save_db(database, dest / ".local/xingyu.sqlite3")
        manifest(dest, "application")
    return True


def cli():
    p = argparse.ArgumentParser(description="本机版本操作不会覆盖原目录。仅恢复自己保管的可信备份。")
    ops = p.add_subparsers(dest="action", required=True)
    for cmd, help_text in (
        ("backup", "备份应用、城市资料及账号数据库，不含密钥"),
        ("export", "导出城市数据包"),
        ("check", "核对已生成的应用或备份目录"),
    ):
        a = ops.add_parser(cmd, help=help_text)
        a.add_argument("folder", type=Path, nargs="?")
    for cmd, help_text in (
        ("prepare", "从编辑好的三份 JSON 生成城市包"),
        ("install", "用新资料在新目录生成完整应用"),
        ("restore", "恢复到一个全新目录"),
    ):
        op = ops.add_parser(cmd, help=help_text)
        op.add_argument("source", type=Path)
        op.add_argument("target", type=Path)
    args = p.parse_args()
    stamp = datetime.now().strftime("%Y%m%d-%H%M%S")
    if args.action == "check":
        info = check((args.folder or ROOT).resolve())
        print("文件完整。", info["application"], info["data"])
        return
    if args.action in ("export", "prepare"):
        dest = args.target if args.action == "prepare" else (args.folder or ROOT / ("城市资料-" + stamp))
        code = export_pack(ROOT, dest, getattr(args, "source", None))
        print("城市资料已导出。", code, dest.resolve())
        return
    env = configuration()
    database = Path(env.get("XY_DATA_DIR") or ROOT / ".local").resolve() / "xingyu.sqlite3"
    if args.action == "backup":
        dest = args.folder or ROOT / ".snapshots" / stamp
        snapshot(ROOT, dest, database)
        print("备份已保存。请仅在本机保管，勿上传或发送给他人。")
    elif args.action == "restore":
        dest = args.target
        restore(args.source.resolve(), dest)
        print("已恢复到新目录。")
    else:
        dest = args.target
        if not install(ROOT, args.source.resolve(), dest, database):
            print("已是相同版本，未新增记录。")
            return
        print("已在新目录生成新版本。")
    print(dest.resolve())
    print("旧目录保留。密钥文件单独管理，新目录默认使用本地模式。")


def main():
    try:
        cli()
    except (
        KeyError,
        TypeError,
        ValueError,
        IndexError,
        AttributeError,
        OSError,
        sqlite3.Error,
        RecursionError,
    ):
        raise RuntimeError(
            "本次操作没有完成。请核对源文件、完整性、版本，目标必须为不存在的新目录。已有数据未覆盖。"
        ) from None


if __name__ == "__main__":
    main()
