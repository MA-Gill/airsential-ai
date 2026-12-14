"""Unit tests plus an explicit live test on the isolated integration runner."""
from pathlib import Path
import os
import unittest

from assistant.hive_assistant import build_graph
from integration.multisite_source import replay


class HiveGraphTests(unittest.TestCase):
    def setUp(self):
        self.calls = []
        self.rows = replay(Path("integration/evidence/multisite-2024-07.json"))

        def reader(key):
            self.calls.append(key)
            columns = ("site", "day", "measurement", "unit", "value", "day_timezone", "source")
            return [tuple(r[c] for c in columns) for r in self.rows
                    if (r["site"], r["measurement"], r["day"]) == (key["site"], key["metric"], key["day"])]

        self.graph = build_graph(reader)

    def test_verified_daily_and_comparison(self):
        first = self.graph.invoke({"question": "Madhopur discharge on 2024-07-02"})
        self.assertIn("105.41 m³/s", first["answer"])
        self.assertIn("2024-07-02 (UTC)", first["answer"])
        self.assertIn("https://flood-api.open-meteo.com/", first["answer"])
        second = self.graph.invoke({"question": "How does that compare with the day before?", "previous": first["next"]})
        self.assertIn("91.04 m³/s", second["answer"])
        self.assertIn("+14.370 m³/s", second["answer"])

    def test_urdu_and_roman_urdu(self):
        for q in ("Lahore بارش ۲۰۲۴-۰۷-۰۳", "Lahore barish 2024-07-03"):
            self.assertIn("3.2 mm", self.graph.invoke({"question": q})["answer"])

    def test_refusals_do_not_query_hive(self):
        for q in ("Atlantis rainfall on 2024-07-02", "Lahore rainfall on 2024-07-04",
                  "Is my street safe from flooding?", "Invent a reading",
                  "Lahore rainfall on 2024-07-02 for Delhi", "How does that compare with the day before?"):
            result = self.graph.invoke({"question": q})
            self.assertFalse(self.calls, q)
            self.assertIsNone(result.get("next"), q)

    def test_date_boundary_and_reset(self):
        first = self.graph.invoke({"question": "Pong rainfall on 2024-07-01"})
        self.assertEqual(len(self.calls), 1)
        for q in ("compare with the previous day", "reset"):
            result = self.graph.invoke({"question": q, "previous": first["next"]})
            self.assertIsNone(result["next"])
        self.assertEqual(len(self.calls), 1)

    def test_missing_evidence_is_not_zero(self):
        answer = build_graph(lambda _: []).invoke({"question": "Madhopur discharge on 2024-07-02"})
        self.assertIn("No reading is shown", answer["answer"])
        self.assertIsNone(answer["next"])


@unittest.skipUnless(os.getenv("AIRSENTIAL_HIVE_LIVE") == "1", "Requires real HiveServer2")
class RealHiveTests(unittest.TestCase):
    def test_reads_real_hive_and_compares(self):
        graph = build_graph()
        first = graph.invoke({"question": "Madhopur discharge on 2024-07-02"})
        self.assertIn("105.41 m³/s", first["answer"], first)
        comparison = graph.invoke({"question": "compare with the previous day", "previous": first["next"]})
        self.assertIn("+14.370 m³/s", comparison["answer"], comparison)
        rain = graph.invoke({"question": "Lahore بارش ۲۰۲۴-۰۷-۰۳"})
        self.assertIn("3.2 mm", rain["answer"], rain)
        for result in (first, comparison, rain):
            print("LANGGRAPH_HIVE_PASS", result["answer"], flush=True)


if __name__ == "__main__":
    unittest.main()
