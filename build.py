"""Recreate the public panel, all experiments and the standalone website."""
import csv
import hashlib
import json
from pathlib import Path
import subprocess
import sys

HERE = Path(__file__).resolve().parent
DATA, OUT = HERE / "data", HERE / "results"
OUT.mkdir(exist_ok=True)
YEARS = range(2010, 2026)
ALIASES = {"USA": "United States", "Viet Nam": "Vietnam", "Korea": "South Korea",
           "Turkiye": "Turkey", "European Union": "European Union (27)"}


def read_json(path):
    return json.loads(path.read_text(encoding="utf-8"))


def panel():
    """Left-universe: individual markets covered by OWID plus explicit World."""
    markets = {}
    for metric in ("share", "sales"):
        with (DATA / f"{metric}.csv").open(encoding="utf-8", newline="") as stream:
            rows = csv.reader(stream)
            next(rows)
            for name, code, year, value in rows:
                if len(code) != 3 and code != "OWID_WRL":
                    continue  # Never add regions, residual areas or the EU to countries.
                market = markets.setdefault(code, {"name": name, "rows": {}})
                row = market["rows"].setdefault(int(year), {})
                assert market["name"] == name and metric not in row and int(year) in YEARS
                row[metric] = float(value)
                assert 0 <= row[metric] and (metric != "share" or row[metric] <= 100)

    codes = {m["name"]: key for key, m in markets.items()}
    for year in YEARS:
        for record in read_json(DATA / f"points{year}.json"):
            assert record["year"] == year and record["category"] == "Historical"
            assert record["parameter"] == "EV charging points" and record["unit"] == "charging points"
            region = record["region"]
            code = codes.get(ALIASES.get(region, region))
            if not code:
                continue
            row = markets[code]["rows"].setdefault(year, {})
            kind = record["powertrain"].removeprefix("Publicly available ")
            assert kind in ("slow", "fast", "ultra-fast") and kind not in row
            assert record["value"] >= 0
            row[kind] = record["value"]
            # Sum only the speed categories actually published for this location-year.
            row["points"] = row.get("points", 0) + row[kind]
    return markets


def build():
    assets = HERE / "web"
    markets = panel()
    shapes = read_json(DATA / "map.json")
    assert set(markets) - {s["id"] for s in shapes} == {"OWID_WRL"}
    with (OUT / "panel.csv").open("w", newline="", encoding="utf-8") as f:
        writer = csv.DictWriter(f, fieldnames="code name year share sales points slow fast ultra-fast".split(),
                                lineterminator="\n")
        writer.writeheader()
        for code, data in sorted(markets.items()):
            for year, row in sorted(data["rows"].items()):
                writer.writerow(dict(code=code, name=data["name"], year=year, **row))
    review = read_json(OUT / "models.json")
    payload = {"markets": markets, "shapes": shapes, **review}
    html = (assets / "base.html").read_text(encoding="utf-8")
    sources = {"CSS": ["style.css", "atlas.css", "residuals.css"],
               "REPORT": ["paper.html"],
               "SCRIPT": ["atlas.js", "residuals.js", "app.js"]}
    for token, files in sources.items():
        fragment = "\n".join((assets / name).read_text(encoding="utf-8") for name in files)
        html = html.replace(f"@@{token}@@", fragment)
    html = html.replace("@@DATA@@", json.dumps(payload, ensure_ascii=True, allow_nan=False,
                                                separators=(",", ":")).replace("</", "<\\/"))
    assert "@@" not in html
    (HERE / "index.html").write_text(html, encoding="utf-8", newline="\n")
    print("Built index.html with", len(markets) - 1, "markets and", len(review["predictions"]), "model rows.")


if __name__ == "__main__":
    for name, digest in read_json(HERE / "checksums.json").items():
        if hashlib.sha256((DATA / name).read_bytes()).hexdigest() != digest:
            raise ValueError(f"Changed input {name}. Review before replacing the frozen snapshot.")
    if "--web-only" not in sys.argv:
        subprocess.run([sys.executable, "models.py"], check=True, cwd=HERE)
    build()
