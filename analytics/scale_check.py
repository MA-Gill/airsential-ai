"""Synthetic records only. No external data, web export, Kafka or live river IDs."""
import json
import os
import tempfile
import time
from pathlib import Path
from pyspark.sql import SparkSession, functions as F

spark = (SparkSession.builder.master("local[2]").appName("AirSential synthetic check")
         .config("spark.sql.shuffle.partitions", "8").config("spark.ui.enabled", "false")
         .getOrCreate())
spark.sparkContext.setLogLevel("ERROR")
try:
    with tempfile.TemporaryDirectory() as temp:
        t0 = time.perf_counter()
        # Site IDs 0 to 999. For each site days 0 to 999 cycle through 0..99 tenths of a mm ten times.
        source = spark.range(0, 1_000_000, 1, 8).selectExpr(
            "cast(id div 1000 as int) as site", "cast(id % 1000 as int) as day",
            "cast((id + (id div 1000)) % 100 as int) as tenths_mm")
        # Repeat every day ending in 99. This changes totals if the duplicate passes through.
        events = source.unionByName(source.filter("day % 100 = 99"))
        path = str(Path(temp) / "events")
        events.write.parquet(path)
        replay = spark.read.parquet(path)
        raw = replay.agg(F.count("*"), F.sum("tenths_mm")).first()
        assert tuple(raw) == (1_010_000, 49_995_000), raw
        clean = replay.dropDuplicates(["site", "day"])
        clean.createOrReplaceTempView("synthetic")
        groups = spark.sql("""SELECT site, count(*) AS days, sum(tenths_mm) AS total
                              FROM synthetic GROUP BY site""").collect()
        assert {r.site for r in groups} == set(range(1000))
        assert len(groups) == 1000 and all(r.days == 1000 and r.total == 49500 for r in groups)
        result = dict(kind="synthetic Spark local[2]", raw=raw[0], unique=sum(r.days for r in groups),
                      sites=len(groups), clean_tenths_mm=sum(r.total for r in groups),
                      parquet_bytes=sum(p.stat().st_size for p in Path(path).glob("*.parquet")),
                      elapsed_seconds=round(time.perf_counter()-t0, 2))
        print("SYNTHETIC_PASS "+json.dumps(result))
        if os.environ.get("GITHUB_STEP_SUMMARY"):
            with open(os.environ["GITHUB_STEP_SUMMARY"],"a") as stream:
                stream.write("## Synthetic Spark check\n\nOne hosted machine with two Spark threads. Timing includes generation, Parquet write and read, verification and aggregation after Spark startup. No real observations or cluster throughput measurements.\n\n")
                for k, v in result.items():
                    stream.write(f"- **{k}** {v}\n")
finally:
    spark.stop()
