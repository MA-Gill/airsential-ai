"""Capture a bounded, reproducible six-site archive sample. Standard library only."""
from concurrent.futures import ThreadPoolExecutor
from datetime import date, datetime, time, timedelta, timezone
from hashlib import sha256
import json
from math import isfinite
from pathlib import Path
from urllib.parse import urlencode, urlparse
from urllib.request import urlopen

ROOT = Path(__file__).resolve().parents[1]
DAYS = tuple(f"2024-07-{i:02}" for i in range(1, 4))
SITES = {
    "Lahore": ("PK", "Asia/Karachi", 5 * 3600, (31.55, 74.34)),
    "Sukkur": ("PK", "Asia/Karachi", 5 * 3600, (27.68, 68.85)),
    "Jhelum": ("PK", "Asia/Karachi", 5 * 3600, (32.93, 73.73)),
    "Taunsa": ("PK", "Asia/Karachi", 5 * 3600, (30.51, 70.85)),
    "Pong": ("IN", "Asia/Kolkata", 19800, (31.97, 75.95)),
    "Madhopur": ("IN", "Asia/Kolkata", 19800, (32.37, 75.60)),
}
VARIABLES = {
    "precipitation_sum": ("mm", "archive-api.open-meteo.com", "archive"),
    "river_discharge": ("m³/s", "flood-api.open-meteo.com", "flood"),
}
LIMIT = 64 * 1024
REGISTRY = {s["name"]: s for s in json.loads((ROOT / "web/src/geo.json").read_text())["sites"]}


def number(value):
    return type(value) in (int, float) and isfinite(value)


def query(site, metric):
    _, tz, _, weather_point = SITES[site]
    _, host, endpoint = VARIABLES[metric]
    grid = REGISTRY[site]
    point = weather_point if endpoint == "archive" else (grid["lat"], grid["lon"])
    return "https://" + host + "/v1/" + endpoint + "?" + urlencode({
        "latitude": point[0], "longitude": point[1], "start_date": DAYS[0],
        "end_date": DAYS[-1], "daily": metric, "timezone": tz if endpoint == "archive" else "GMT",
    })


def normalize(site, metric, payload):
    region, tz, offset, weather_point = SITES[site]
    unit, _, endpoint = VARIABLES[metric]
    grid = REGISTRY[site]
    is_weather = endpoint == "archive"
    expected_offset = offset if is_weather else 0
    expected_point = weather_point if is_weather else grid["grid"]
    tolerance = 0.30 if is_weather else 0.001
    point = [payload.get("latitude"), payload.get("longitude")]
    if any(not number(a) or abs(a - b) > tolerance for a, b in zip(point, expected_point)):
        raise ValueError(f"{site}: returned coordinates do not match {metric}")
    if type(payload.get("utc_offset_seconds")) is not int or payload["utc_offset_seconds"] != expected_offset:
        raise ValueError(f"{site}: incorrect time window for {metric}")
    if payload.get("daily_units", {}).get(metric) != unit or tuple(payload.get("daily", {}).get("time", [])) != DAYS:
        raise ValueError(f"{site}: wrong units or dates for {metric}")
    values = payload["daily"].get(metric, [])
    if len(values) != len(DAYS) or any(not number(v) or v < 0 for v in values):
        raise ValueError(f"{site}: missing or invalid {metric}")
    clock = timezone(timedelta(seconds=expected_offset))
    return [{
        "event_id": f"{site}/{metric}/{day}", "site": site, "region": region, "day": day,
        "measurement": metric, "unit": unit, "value": value, "mode": "historical",
        "event_time": datetime.combine(date.fromisoformat(day), time(), clock).astimezone(timezone.utc).isoformat(),
        "day_timezone": tz if is_weather else "UTC", "source": query(site, metric),
        "grid_lat": point[0], "grid_lon": point[1],
    } for day, value in zip(DAYS, values)]


def capture(pair):
    site, metric = pair
    url = query(site, metric)
    with urlopen(url, timeout=30) as response:
        if urlparse(response.geturl()).hostname != urlparse(url).hostname:
            raise ValueError("Unexpected provider redirect")
        raw = response.read(LIMIT + 1)
    if len(raw) > LIMIT:
        raise ValueError(f"{site}: response above sample size limit")
    rows = normalize(site, metric, json.loads(raw))
    print(f"CAPTURE {site} {metric} {rows[0]['unit']}: {[row['value'] for row in rows]}", flush=True)
    return {"site": site, "measurement": metric, "url": url,
            "response_sha256": sha256(raw).hexdigest()}, rows


def replay(path):
    sample = json.loads(path.read_text())
    rows = sample["events"]
    # Validate the committed representation without network or a synthetic fallback.
    expected = {f"{site}/{metric}/{day}" for site in SITES for metric in VARIABLES for day in DAYS}
    if len(rows) != len(expected) or {r["event_id"] for r in rows} != expected:
        raise ValueError("Missing or repeated archive records")
    for site in SITES:
        for metric, (unit, _, _) in VARIABLES.items():
            selected = sorted((r for r in rows if r["site"] == site and r["measurement"] == metric), key=lambda r: r["day"])
            if len(selected) != len(DAYS) or len({(r["grid_lat"], r["grid_lon"]) for r in selected}) != 1:
                raise ValueError("A site is incomplete or changes grid within the archive")
            first = selected[0]
            payload = {"latitude": first["grid_lat"], "longitude": first["grid_lon"],
                       "utc_offset_seconds": SITES[site][2] if metric == "precipitation_sum" else 0,
                       "daily_units": {metric: unit}, "daily": {
                           "time": [r["day"] for r in selected], metric: [r["value"] for r in selected],
                       }}
            if normalize(site, metric, payload) != selected:
                raise ValueError(f"Inconsistent replay metadata: {site} / {metric}")
    return rows


if __name__ == "__main__":
    import argparse
    parser = argparse.ArgumentParser()
    parser.add_argument("output", type=Path, help="new JSON file; existing evidence is never overwritten")
    args = parser.parse_args()
    with ThreadPoolExecutor(max_workers=3) as pool:
        samples = list(pool.map(capture, ((site, metric) for site in SITES for metric in VARIABLES)))
    document = {
        "schema_version": 1, "retrieved_at_utc": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "mode": "historical", "sources": [meta for meta, _ in samples],
        "events": [row for _, rows in samples for row in rows],
    }
    with args.output.open("x") as out:
        json.dump(document, out, indent=2, ensure_ascii=False)
        out.write("\n")
    print(f"Validated {len(replay(args.output))} records across {len(SITES)} sites")
