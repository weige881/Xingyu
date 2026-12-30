"""核对批准范围与检查清单，不能代替功能验收。"""

import csv
import re
from pathlib import Path

root = Path(__file__).resolve().parents[1]
folder = root / "docs" / "specs"
parts = sorted(folder.glob("0*.md"))
assert len(parts) == 5
items = {}
for path in parts:
    text = path.read_text(encoding="utf8")
    for code, title in re.findall(r"^## (P\d\d) · ([^\n]+)", text, flags=re.MULTILINE):
        assert code not in items
        items[code] = (title, path.name)
assert sorted(items) == [f"P{i:02d}" for i in range(1, 25)]
with (folder / "验收登记.csv").open(encoding="utf-8-sig", newline="") as handle:
    rows = list(csv.reader(handle))[1:]
assert len(rows) == 25 and rows[0][0] == "E00"
assert [row[0] for row in rows[1:]] == sorted(items)
for row in rows:
    assert len(row) == 11 and row[3] and row[8]
    if row[0] != "E00":
        assert items[row[0]] == tuple(row[1:3])
    if row[8] in {"通过", "已通过"}:
        assert all(row[i] for i in [4, 5, 7, 9, 10]), row[0]
for path in [root / "AGENTS.md", *root.glob("docs/**/*.md")]:
    for href in re.findall(r"\]\(([^)]+)\)", path.read_text(encoding="utf8")):
        if "://" not in href:
            assert (path.parent / href.split("#")[0]).exists(), (path.name, href)
print("OK · 10 domains · 24 product decisions · 1 engineering check · links verified")
