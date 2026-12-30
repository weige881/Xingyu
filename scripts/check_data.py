"""离线核对城市数据，不接触用户配置。"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from app.bundles import ROOT, check_data, edition, read_catalog

if __name__ == "__main__":
    data = read_catalog(ROOT)
    counts, local = check_data(data, ROOT / "web" / "public" / "assets")
    for city in ("北京", "成都", "上海"):
        print(city, counts[city], local[city])
    print(
        edition(data),
        len(data["cities"]),
        "destinations indexed,",
        sum(counts.values()),
        "place records,",
        len(data["credits"]),
        "photo credits,",
        len(data["maps"]),
        "local maps",
    )
