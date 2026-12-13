"""Bounded Kafka replay and HDFS validation for the DS422 cloud test."""
import json
import os
from pathlib import Path
from urllib.request import urlopen

from kafka import KafkaProducer
from pyspark.sql import SparkSession, functions as F

URL = ("https://archive-api.open-meteo.com/v1/archive?latitude=31.55&longitude=74.34"
       "&start_date=2024-07-01&end_date=2024-07-03&daily=precipitation_sum&timezone=Asia%2FKarachi")
# Open-Meteo (CC BY 4.0), browser retrieval on 2026-12-13, Lahore query above.
dates = ["2024-07-01", "2024-07-02", "2024-07-03"]
values = [0.9, 1.2, 3.2]
source = "archived browser response"
try:
    with urlopen(URL, timeout=12) as resp:
        payload = json.load(resp)
    assert payload["daily"]["time"] == dates
    assert payload["daily_units"]["precipitation_sum"] == "mm"
    actual = payload["daily"]["precipitation_sum"]
    assert len(actual) == 3 and all(isinstance(v, (int, float)) and 0 <= v <= 2000 for v in actual)
    values, source = actual, "new archive download"
except Exception as exc:
    print("Download unavailable or invalid:", type(exc).__name__, flush=True)
print("HISTORICAL REPLAY", source, values, URL, flush=True)
events = [dict(site="Lahore", day=d, mm=v, event_id="LHE/" + d, mode="historical",
               unit="mm", source=URL, event_time=d+"T00:00:00+05:00")
          for d, v in zip(dates, values)]
topic = "rainfall-test"
def publish(rows):
    producer = KafkaProducer(bootstrap_servers="127.0.0.1:9092", acks="all",
                             max_block_ms=25000, request_timeout_ms=15000)
    try:
        for row in rows:
            result = producer.send(topic, key=b"Lahore", value=json.dumps(row).encode()).get(timeout=25)
            print("KAFKA", result.topic, result.partition, result.offset, row["event_id"], flush=True)
    finally:
        producer.close(timeout=5)

root = "hdfs://127.0.0.1:9000/airsential/"
spark = SparkSession.builder.appName("AirSentialCloudTest").getOrCreate()
spark.sparkContext.setLogLevel("WARN")
def consume():
    stream = (spark.readStream.format("kafka").option("kafka.bootstrap.servers","127.0.0.1:9092")
              .option("subscribe",topic).option("startingOffsets","earliest").load())
    q = (stream.selectExpr("topic", "partition", "offset", "CAST(value AS STRING) AS raw")
         .writeStream.format("parquet").option("path",root+"bronze")
         .option("checkpointLocation",root+"checkpoint")
         .trigger(availableNow=True).start())
    if not q.awaitTermination(120):
        q.stop()
        raise TimeoutError("Streaming query stalled")
    return spark.read.parquet(root+"bronze").count()

try:
    publish(events)
    assert consume() == 3
    publish(events[-1:])
    assert consume() == 4
    schema = "site string, day string, mm double, event_id string, mode string, unit string, source string, event_time string"
    clean = (spark.read.parquet(root+"bronze").select(F.from_json("raw",schema).alias("e"))
             .select("e.*").filter("mm >= 0 AND unit = 'mm' AND event_id IS NOT NULL")
             .dropDuplicates(["event_id"]))
    clean.write.mode("overwrite").parquet(root+"silver")
    gold = spark.read.parquet(root+"silver").groupBy("site").agg(
        F.count("*").alias("n_days"), F.round(F.sum("mm"),3).alias("total_mm"))
    gold.write.mode("overwrite").parquet(root+"gold")
    row = spark.read.parquet(root+"gold").first()
    assert row.n_days == 3 and abs(row.total_mm - sum(values)) < 0.001
    Path("expected.txt").write_text(str(round(sum(values),3)))
    print("SPARK PASS: 4 raw messages, 3 unique site-days after recovery.",row,flush=True)
finally:
    spark.stop()
