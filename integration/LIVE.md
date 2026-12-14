# On-demand live intake pilot

From a remote workspace, `python integration/live_producer.py` fetches and validates one Lahore current-precipitation estimate and one Ravi near Lahore daily discharge forecast. Despite live retrieval, both values are modelled. Neither is an official gauge observation or warning.

A dry run prints the exact source URL, returned grid, measurement window, UTC valid time, retrieval time and units. Precipitation is a sum over the preceding interval, per [Open-Meteo's weather documentation](https://open-meteo.com/en/docs). For the discharge forecast, midnight marks the UTC day, not an observation time. If either source is invalid or unavailable, the producer does not publish a batch.

Use `--publish` only with the pinned Kafka client and an existing private broker on loopback with the `airsential-live` topic. The producer keys messages by site, does not create topics, and prints partition and offset only after acknowledgement. Do not forward broker ports. The live topic is separate from the historical replay. If a send fails mid-batch, a retry can repeat an acknowledged event. The ID represents the same site, metric and period across retries; the downstream consumer still needs an explicit policy for revised values.

Validation: nine offline producer/archive tests passed on 14 December 2026. A remote dry run fetched both requested data sources and accepted their actual grids, units and dates. A real Kafka write and the downstream Spark, HDFS and Hive checks for this live topic have not been verified. Use the historical integration evidence for the classroom pipeline until they pass.
