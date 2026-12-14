"""One bounded, on-demand Lahore/Ravi batch; never a historical fallback."""
from datetime import date, datetime, time, timedelta, timezone
import json
from urllib.parse import urlencode
from urllib.request import HTTPRedirectHandler, build_opener

from multisite_source import LIMIT, REGISTRY, SITES, number

UTC = timezone.utc
SITE = "Lahore"
TOPIC = "airsential-live"
BROKER = "127.0.0.1:9092"
GRID = REGISTRY[SITE]


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


def source_url(kind):
    if kind == "weather":
        lat, lon = SITES[SITE][3]
        base = "https://api.open-meteo.com/v1/forecast"
        params = {"current": "precipitation"}
    elif kind == "river":
        lat, lon = GRID["lat"], GRID["lon"]
        base = "https://flood-api.open-meteo.com/v1/flood"
        params = {"daily": "river_discharge", "forecast_days": 1}
    else:
        raise ValueError("Unsupported live measurement")
    return base + "?" + urlencode(dict(latitude=lat, longitude=lon, timezone="GMT", **params))


def normalize(kind, payload, captured):
    url = source_url(kind)
    if captured.utcoffset() != timedelta(0):
        raise ValueError("Capture time must be UTC")
    if type(payload.get("utc_offset_seconds")) is not int or payload["utc_offset_seconds"] != 0:
        raise ValueError("Unexpected time zone")
    point = payload.get("latitude"), payload.get("longitude")
    expected, tolerance = (SITES[SITE][3], .30) if kind == "weather" else (GRID["grid"], .001)
    if any(not number(x) or abs(x-y) > tolerance for x, y in zip(point, expected)):
        raise ValueError("Unexpected model grid")
    if kind == "weather":
        metric, unit, data_kind = "precipitation", "mm", "current_model_estimate"
        current = payload["current"]
        when = datetime.strptime(current["time"], "%Y-%m-%dT%H:%M").replace(tzinfo=UTC)
        interval = current["interval"]
        if type(interval) is not int or not 0 < interval <= 3600:
            raise ValueError("Unexpected precipitation interval")
        if not -timedelta(minutes=15) <= captured - when <= timedelta(hours=2):
            raise ValueError("Current estimate outside freshness window")
        value = current[metric]
        returned_unit = payload["current_units"][metric]
    else:
        metric, unit, data_kind = "river_discharge", "m³/s", "daily_model_forecast"
        days, values = payload["daily"]["time"], payload["daily"][metric]
        if days != [captured.date().isoformat()] or len(values) != 1:
            raise ValueError("River day does not match capture day")
        when = datetime.combine(date.fromisoformat(days[0]), time(), UTC)
        interval, value = 86400, values[0]
        returned_unit = payload["daily_units"][metric]
    if returned_unit != unit or not number(value) or value < 0:
        raise ValueError("Invalid units or reading")
    stamp = when.isoformat()
    return dict(event_id=f"live/{SITE}/{metric}/{stamp}/{interval}", site=SITE, region="PK",
                day=when.date().isoformat(), measurement=metric, unit=unit, value=value,
                mode="live", data_kind=data_kind, event_time=stamp,
                interval_seconds=interval, day_timezone="UTC", source=url,
                retrieved_at=captured.isoformat(), grid_lat=point[0], grid_lon=point[1])


def capture():
    """Fail the batch if either source is unavailable; never use a cached substitute."""
    opener = build_opener(NoRedirect())
    rows = []
    for kind in ("weather", "river"):
        with opener.open(source_url(kind), timeout=15) as response:
            raw = response.read(LIMIT + 1)
        if len(raw) > LIMIT:
            raise ValueError("Provider response exceeded the sample size limit")
        rows.append(normalize(kind, json.loads(raw), datetime.now(UTC)))
    return rows


def publish(rows, factory=None):
    if factory is None:
        from kafka import KafkaProducer
        factory = KafkaProducer
    producer = factory(bootstrap_servers=BROKER, acks="all", max_block_ms=15000,
                       request_timeout_ms=12000, allow_auto_create_topics=False)
    try:
        for row in rows:
            result = producer.send(TOPIC, key=row["site"].encode(),
                                   value=json.dumps(row, allow_nan=False).encode()).get(timeout=15)
            print(f"LIVE_KAFKA {result.topic} {result.partition} {result.offset} {row['event_id']}")
    finally:
        producer.close(timeout=5)


if __name__ == "__main__":
    import argparse
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--publish", action="store_true",
                        help="Send the validated batch to the existing loopback Kafka live topic")
    args = parser.parse_args()
    records = capture()
    for row in records:
        print(json.dumps(row, ensure_ascii=False))
    if args.publish:
        publish(records)
