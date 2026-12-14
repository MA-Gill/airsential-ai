"""Reconcile Beeline output against the independently validated archive."""
from collections import Counter, defaultdict
import csv
import json
import os
from pathlib import Path
from statistics import mean
import sys

from multisite_source import replay

ARCHIVE = Path(__file__).resolve().parent / "evidence/multisite-2024-07.json"


def check(filename):
    groups = defaultdict(list)
    events = replay(ARCHIVE)
    for item in events:
        key = (item["site"], item["region"], item["measurement"], item["unit"])
        groups[key].append(item["value"])
    assert len(groups) == 12
    region_groups = Counter((region, metric, unit) for _, region, metric, unit in groups)
    matched, regions, examples, verified_groups = set(), set(), [], []
    expected = next(r for r in events if r["event_id"] == "Madhopur/river_discharge/2024-07-02")
    with open(filename, newline="", encoding="utf-8") as source:
        for row in csv.reader(source):
            if not row:
                continue
            label, *cells = row
            if label == "PILOT_SITE":
                site, region, metric, unit, count, avg, peak = cells
                key = (site, region, metric, unit)
                assert key not in matched and key in groups, row
                values = groups[key]
                assert int(count) == len(values) == 3, row
                assert abs(float(avg) - mean(values)) <= 0.00051, row
                assert abs(float(peak) - max(values)) <= 0.00051, row
                matched.add(key)
                verified_groups.append({"site": site, "region": region, "measurement": metric, "unit": unit,
                                        "n_days": int(count), "mean_daily": float(avg), "peak_daily": float(peak)})
            if label == "PILOT_REGION":
                region, metric, unit, sites, days = cells
                key = (region, metric, unit)
                assert key not in regions and key in region_groups, row
                assert int(sites) == region_groups[key] and int(days) == int(sites) * 3, row
                regions.add(key)
            if label == "PILOT_VALUE":
                site, day, unit, value, tz, url = cells
                assert [site, day, unit, tz, url] == [expected[k] for k in ("site", "day", "unit", "day_timezone", "source")], row
                assert float(value) == expected["value"], row
                examples.append(expected)
    assert matched == set(groups), "Missing Hive site/metric group"
    assert regions == set(region_groups), "Missing Hive regional group"
    assert len(examples) == 1, "Expected exactly one cited comparison example"
    return {"historical_records": len(events), "site_metric_groups": len(matched),
            "regional_metric_groups": len(regions), "example": examples[0], "groups": verified_groups}


if __name__ == "__main__":
    result = check(sys.argv[1])
    published = json.loads((ARCHIVE.parents[2] / "web/lib/pilot.json").read_text(encoding="utf-8"))
    for field in result:
        assert published[field] == result[field], "Review changed Hive evidence before publishing: " + field
    Path("multisite-verification.json").write_text(json.dumps(result, indent=2, ensure_ascii=False) + "\n")
    print("HIVE_MULTISITE_PASS", json.dumps(result, ensure_ascii=False))
    if summary := os.environ.get("GITHUB_STEP_SUMMARY"):
        with open(summary, "a", encoding="utf-8") as out:
            out.write("\n### Six-site archive replay\n\n")
            out.write(f"Hive verified {result['historical_records']} distinct historical points in "
                      f"{result['site_metric_groups']} site/metric groups, plus {result['regional_metric_groups']} "
                      "regional groups. Not live ingestion or gauge validation.\n")
