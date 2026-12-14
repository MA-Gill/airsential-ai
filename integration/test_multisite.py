import copy
import csv
from collections import defaultdict
from pathlib import Path
from statistics import mean
from tempfile import TemporaryDirectory
import unittest

from check_multisite import ARCHIVE, check
from multisite_source import DAYS, normalize, replay


class CaptureTests(unittest.TestCase):
    def setUp(self):
        self.weather = {"latitude": 32.38, "longitude": 75.62, "utc_offset_seconds": 19800,
                        "daily_units": {"precipitation_sum": "mm"},
                        "daily": {"time": list(DAYS), "precipitation_sum": [7.9, 8.8, 4.9]}}

    def test_windows(self):
        rain = normalize("Madhopur", "precipitation_sum", self.weather)
        self.assertEqual(rain[0]["event_time"], "2024-06-30T18:30:00+00:00")
        self.assertEqual(rain[0]["day_timezone"], "Asia/Kolkata")
        discharge = next(r for r in replay(ARCHIVE) if r["event_id"] == "Madhopur/river_discharge/2024-07-01")
        self.assertEqual(discharge["event_time"], "2024-07-01T00:00:00+00:00")
        self.assertEqual(discharge["unit"], "m³/s")

    def test_wrong_measurement_data_rejected(self):
        for bad in (None, -1, True, float("nan"), float("inf")):
            with self.subTest(value=bad), self.assertRaises(ValueError):
                payload = copy.deepcopy(self.weather)
                payload["daily"]["precipitation_sum"][0] = bad
                normalize("Madhopur", "precipitation_sum", payload)

    def test_wrong_spatial_or_time_data_rejected(self):
        for key, bad in (("latitude", 33), ("utc_offset_seconds", 18000), ("daily_units", {"precipitation_sum": "in"})):
            with self.subTest(field=key), self.assertRaises(ValueError):
                normalize("Madhopur", "precipitation_sum", dict(self.weather, **{key: bad}))
        broken = copy.deepcopy(self.weather)
        broken["daily"]["time"].reverse()
        with self.assertRaises(ValueError):
            normalize("Madhopur", "precipitation_sum", broken)

    def test_river_grid_mismatch_rejected(self):
        payload = {"latitude": 32.38, "longitude": 75.61, "utc_offset_seconds": 0,
                   "daily_units": {"river_discharge": "m³/s"},
                   "daily": {"time": DAYS, "river_discharge": [91.04, 105.41, 117.3]}}
        with self.assertRaisesRegex(ValueError, "coordinates"):
            normalize("Madhopur", "river_discharge", payload)

    def test_reconciliation_accepts_expected_and_rejects_corrupt_or_missing_rows(self):
        # Synthetic CSV only exercises the parser. A real Beeline run is a separate test.
        events = replay(ARCHIVE)
        sites, regions, rows = defaultdict(list), defaultdict(set), []
        for r in events:
            key = (r["site"], r["region"], r["measurement"], r["unit"])
            sites[key].append(r["value"])
            regions[key[1:]].add(r["site"])
        for key, data in sites.items():
            rows.append(["PILOT_SITE", *key, len(data), round(mean(data), 3), max(data)])
        for key, ids in regions.items():
            rows.append(["PILOT_REGION", *key, len(ids), len(ids)*3])
        pick = next(r for r in events if r["event_id"] == "Madhopur/river_discharge/2024-07-02")
        rows.append(["PILOT_VALUE", *[pick[k] for k in ("site", "day", "unit", "value", "day_timezone", "source")]])
        with TemporaryDirectory() as folder:
            csv_path = Path(folder) / "beeline.csv"

            def write(data):
                with csv_path.open("w", newline="", encoding="utf-8") as stream:
                    csv.writer(stream).writerows(data)

            write(rows)
            self.assertEqual(check(csv_path)["regional_metric_groups"], 4)
            write(rows[:-1])
            with self.assertRaises(AssertionError):
                check(csv_path)
            tampered = copy.deepcopy(rows)
            tampered[0][-2] += 1
            write(tampered)
            with self.assertRaises(AssertionError):
                check(csv_path)


if __name__ == "__main__":
    unittest.main()
