from contextlib import redirect_stdout
import copy
from datetime import datetime, timezone
import io
import json
from types import SimpleNamespace
import unittest

from live_producer import BROKER, TOPIC, normalize, publish

STAMP = datetime(2026, 12, 14, 5, 6, tzinfo=timezone.utc)
WEATHER = dict(latitude=31.56, longitude=74.34, utc_offset_seconds=0,
               current={"time": "2026-12-14T05:00", "interval": 900, "precipitation": 0.4},
               current_units={"precipitation": "mm"})
RIVER = dict(latitude=31.625, longitude=74.27501, utc_offset_seconds=0,
             daily={"time": ["2026-12-14"], "river_discharge": [5.0]},
             daily_units={"river_discharge": "m³/s"})


class LiveTests(unittest.TestCase):
    def test_weather_identity_and_interval(self):
        first = normalize("weather", WEATHER, STAMP)
        self.assertEqual((first["mode"], first["data_kind"], first["unit"], first["interval_seconds"]),
                         ("live", "current_model_estimate", "mm", 900))
        self.assertEqual(first["event_id"], normalize("weather", WEATHER, STAMP.replace(minute=7))["event_id"])
        self.assertEqual(first["event_time"], "2026-12-14T05:00:00+00:00")

    def test_river_is_daily_forecast_not_gauge(self):
        row = normalize("river", RIVER, STAMP)
        self.assertEqual((row["data_kind"], row["day"], row["unit"], row["interval_seconds"]),
                         ("daily_model_forecast", "2026-12-14", "m³/s", 86400))
        self.assertIn("forecast_days=1", row["source"])

    def test_rejects_invalid(self):
        for kind, original, bad in [
            ("weather", WEATHER, {"latitude": 0}),
            ("weather", WEATHER, {"utc_offset_seconds": 18000}),
            ("weather", WEATHER, {"current_units": {"precipitation": "inch"}}),
            ("weather", WEATHER, {"current": dict(WEATHER["current"], time="2026-12-14T02:00")}),
            ("weather", WEATHER, {"current": dict(WEATHER["current"], precipitation=float("nan"))}),
            ("river", RIVER, {"daily": dict(RIVER["daily"], time=["2026-12-13"])}),
            ("river", RIVER, {"daily": dict(RIVER["daily"], river_discharge=[-2])}),
        ]:
            with self.subTest(kind=kind, bad=bad), self.assertRaises(ValueError):
                normalize(kind, dict(copy.deepcopy(original), **bad), STAMP)

    def test_publish_is_loopback_keyed_and_isolated_from_replay(self):
        seen = []
        settings = {}
        class Broker:
            def __init__(self, **kwargs):
                settings.update(kwargs)
            def send(self, topic, key, value):
                seen.append((topic, key, json.loads(value)))
                return SimpleNamespace(get=lambda timeout: SimpleNamespace(topic=topic, partition=0, offset=len(seen)-1))
            def close(self, timeout):
                pass
        with redirect_stdout(io.StringIO()):
            publish([normalize("weather", WEATHER, STAMP), normalize("river", RIVER, STAMP)], Broker)
        self.assertEqual(settings["bootstrap_servers"], BROKER)
        self.assertFalse(settings["allow_auto_create_topics"])
        self.assertEqual([(topic, key) for topic, key, _ in seen], [(TOPIC, b"Lahore")]*2)
        self.assertTrue(all(row["mode"] == "live" for _, _, row in seen))
