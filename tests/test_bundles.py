"""资料校验无需 Windows 运行环境。真实可携带包另用 scripts/rehearse.py。"""

import sqlite3
from contextlib import closing

import pytest

from app.bundles import ROOT, check_data, edition, read_catalog, read_json
from app.core import Store
from app.maintenance import check_db, new_directory, save_db


def test_city_identity_and_deduplication():
    before = read_catalog(ROOT)
    data = read_catalog(ROOT)
    files = ROOT / "web/public/assets"
    counts, local = check_data(data, files, previous=before)
    for city in ("北京", "上海", "成都"):
        assert counts[city] >= 30 and local[city] >= 10
    original = data["catalog"][0]
    original["title"] = "换一段介绍"
    assert edition(before) != edition(data)
    check_data(data, files, previous=before)
    original["name"] = "改名会影响旧收藏"
    with pytest.raises(ValueError):
        check_data(data, files, previous=before)
    data["catalog"].append(original)
    with pytest.raises(ValueError):
        check_data(data, files)


def test_bad_pack_leaves_no_staging_folder(tmp_path):
    dest = tmp_path / "prepared"
    with pytest.raises(ValueError), new_directory(dest) as d:
        value = d / "catalog.json"
        value.write_text('{"city":"上海","city":"成都"}', encoding="utf8")
        read_json(value)
    assert not dest.exists() and not list(tmp_path.iterdir())
    dest.mkdir()
    with pytest.raises(ValueError), new_directory(dest):
        pytest.fail("不应覆盖已有目录")
    assert dest.is_dir()


def test_recovery_with_open_writer(tmp_path):
    db = Store(tmp_path / "before", {})
    backup = tmp_path / "copy.sqlite3"
    with db.connect(True) as c:
        c.execute("INSERT INTO metrics VALUES('2026-12-30','local','gentle','ask',3)")
    with db.connect(True) as c:
        c.execute("UPDATE metrics SET total=8")
        assert save_db(db.path, backup)
    check_db(backup)
    with closing(sqlite3.connect(backup)) as c:
        assert c.execute("SELECT total FROM metrics").fetchone()[0] == 3
    with db.connect() as c:
        assert c.execute("SELECT total FROM metrics").fetchone()[0] == 8
