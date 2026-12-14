# AirSential AI
## Rainfall and river flow in Pakistan and northern India

**University of Central Punjab · DS422 Big Data Analytics · Fall 2026**  
M. Ammar Gill and team · Classroom project · 19 December 2026

[Dashboard](https://airsential-ai.vercel.app/) · [Group script](team.md) · [Architecture diagram and viva](guide.md) · [Classroom notebook](classroom.ipynb)

## Abstract

We examined two ways environmental dashboards can mislead users. Repeated events can inflate an aggregate, and model accuracy can hide missed rare events. A cloud replay of three daily Lahore readings produced 8.5 mm before duplicate removal and 5.3 mm after it. A second test recovered 36 distinct records across six sites. For one grid near Lahore, a linear support vector classifier detected three of five unusually high-flow days in 2024 despite achieving 99.45% accuracy. These experiments show why a user needs the source, units, time period and failure cases alongside a result.

## Research questions

1. Can we reproduce an archive total after replaying a duplicate and restarting a storage service?
2. How do we separate current weather, a modelled river forecast and a saved historical answer?
3. Does a fitted model outperform a previous-day forecast, and how often does it miss unusual flow?

## Data and boundaries

| Source | Coverage used | Interpretation |
| --- | --- | --- |
| Open-Meteo weather and air APIs | 16 preset locations and interactive selection | Current model estimates, 72 completed hours of precipitation and seven-day weather outlook. Air quality has its own timestamp. |
| Open-Meteo flood API and GloFAS | Three daily mean estimates at each selected candidate grid | Eight candidate locations passed proximity checks against mapped rivers. The nearest river line does not establish a gauge match. |
| [Lahore archive](../web/src/replay.json) | 1–3 July 2024 local time | A controlled replay of daily rainfall in mm |
| [Six-site pilot](../web/lib/pilot.json) | Jhelum, Lahore, Sukkur, Taunsa, Madhopur and Pong | Three dates per site and two measures. Precipitation uses local days. River discharge uses UTC. |
| [GloFAS study](../web/src/study.json) | 3,653 daily values from 2015 through 2024 near Lahore | Modelled discharge in m³/s at one grid. The archive contains no independent labels for streets or houses that flooded. |

## Architecture and implementation

```mermaid
flowchart TD
  A[Archived daily readings] --> B[Python producer]
  B --> C[Kafka topic]
  C --> D[Spark Structured Streaming]
  D --> E[HDFS raw events]
  E --> F[Spark deduplication and SQL]
  F --> G[HDFS Parquet summaries]
  G --> H[Hive external tables]
  H --> I[Checked export]
  H --> J[Private LangGraph assistant]
  K[Historical flow series] --> L[Spark MLlib]
  L --> M[Saved model metrics]
  M --> N[Vercel dashboard]
  I --> N
  O[Weather, air and flow APIs] --> N
  N --> P[Public question answering]
```

The historical pipeline runs on a temporary GitHub Actions machine. The dashboard remains available between runs. The public app reads checked outputs and makes separate requests for current estimates. An archived reply therefore continues to describe July 2024 even if the selected map location changes.

| Component | Purpose | What could go wrong |
| --- | --- | --- |
| Producer and Kafka | Serialize and retain events in a partition. Offsets identify log positions. | Two offsets can refer to a single observation. |
| Spark Structured Streaming | Read events, track progress in checkpoints, transform and aggregate records. | Resuming from a checkpoint alone cannot remove duplicates sent by a producer. |
| HDFS | NameNode manages paths and block metadata. DataNode stores blocks. Raw, cleaned and summary layers retain different levels of detail. | One DataNode cannot demonstrate replica failover. |
| Parquet and Hive | Columnar files hold the data. External tables let HiveServer2 query files in place. | Incorrect keys, units or day boundaries change the meaning of a sum. |
| MLlib | Assemble and standardize numerical features, then fit regression and linear SVM models. | Randomly mixing future and past dates can overstate forecast performance. |
| React, Leaflet and Vercel | Show estimates and dates. The river selector is separate from the weather location. | A stale, missing or malformed value can look like a real observation unless explicitly rejected. |
| Public assistant | Match character pairs and triples to example questions. Answer from the selected data or an archive export. | Unfamiliar wording can be misclassified. The public assistant has limited intents and follow-ups. |
| Private assistant | LangGraph controls retrieval of allowed historical records through HiveServer2 during a cloud run. | The temporary service ends when the runner shuts down. |

## Experiment 1 · Recover the correct total

The [cloud test](https://github.com/MA-Gill/airsential-ai/actions/runs/49218412138) replays 0.9, 1.2, 3.2 and another 3.2 mm. The last two messages represent 3 July. Adding all four gives 8.5 mm. Keeping one event per site and day gives 5.3 mm. The test restarted the HDFS DataNode and verified the saved results through Hive. It demonstrates recovery after a restart on the same machine.

In the second replay, six sites × three days × two measurements gives 36 unique records. The input included a deliberate repeat, for 37 Kafka messages. The test checked 12 site and measure groups and four regional groups. For Madhopur the assistant retrieved 91.04 m³/s on 1 July and 105.41 m³/s on 2 July UTC, a difference of +14.37 m³/s. This is a difference between two model estimates.

## Experiment 2 · Predict next-day discharge

The [training script](../analytics/study.py) uses the previous day, the value seven days earlier, the previous change, the monthly threshold and the gap from that threshold. For each month, Spark estimated the 95th percentile using 2015–2022 only. The feature pipeline fit its scaler on the training period. Requiring seven preceding days left 2,915 training examples. We used the next 365 days for validation and the last 366 for testing. At each forecast date only earlier flow readings were input.

| Year | Days above threshold | Regression MAE | Repeat-yesterday MAE | SVM precision | SVM recall | SVM F1 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 2023 validation | 15 | 29.670 | 29.290 | 100% | 33.33% | 0.50 |
| 2024 test | 5 | 22.438 | 15.609 | 100% | 60% | 0.75 |

MAE averages the absolute prediction errors in m³/s. In 2024 repeating yesterday’s value reduced this error by 6.829 m³/s compared with regression. We would retain that simple baseline for this grid under this metric. The [independent check](https://github.com/MA-Gill/airsential-ai/actions/runs/49218825698) trained again, checked all dates and reproduced the published metrics.

| 2024 SVM | Actual high | Actual ordinary |
| --- | ---: | ---: |
| Predicted high | 3 | 0 |
| Predicted ordinary | 2 | 361 |

Accuracy was (3 + 361) / 366 = 99.45%. An always-ordinary classifier would already reach 361 / 366 = 98.63% and catch no high days. Precision was 3 / 3 = 100%. Recall was 3 / 5 = 60%. F1 was 2 × 3 / (2 × 3 + 0 + 2) = 0.75. The previous-day classifier also found three high days but produced three false alarms, giving F1 of approximately 0.545. With five positives, a single additional miss changes recall by 20 percentage points. Results from one grid cannot establish reliability across the wider region.

## Experiment 3 · A million synthetic site-days

The [isolated Spark test](https://github.com/MA-Gill/airsential-ai/actions/runs/49347650989) used 1,000 artificial sites and 1,000 artificial days per site. We added a duplicate on ten days per site. The input therefore contained 1,010,000 rows. After removing duplicates by site and day, Spark SQL returned 1,000 groups, each with 1,000 distinct days and an exact expected sum of 49,500 tenths of a millimetre. Integer units avoid rounding ambiguity.

The [test script](../analytics/scale_check.py) measured **7.88 seconds** on one GitHub-hosted Linux machine using Spark local mode with two threads. Timing included generation, Parquet write and read, checks, duplicate removal, aggregation and collection of 1,000 results. It excluded Spark startup. The values are repetitive and compress well. This one run measures a controlled local Spark workload. It cannot establish throughput for Kafka, HDFS, Hive or a multi-machine cluster. No synthetic value enters the weather dashboard.

## Reliability tests · 14 December 2026

| Test | Result and evidence |
| --- | --- |
| [Web build and 19 automated tests](https://github.com/MA-Gill/airsential-ai/actions/runs/49218412157) | All 19 passed. Browser checks also covered an offline transition, a missing current reading, stale time, incorrect temperature unit, a simulated HTTP 429 and a valid response after reload. |
| [Signed-out production test](https://github.com/MA-Gill/airsential-ai/actions/runs/49218412148) | At 1440 and 390 pixels, Chromium loaded map tiles, weather, AQI and three daily river estimates. Checked source links, follow-up questions, Delhi selection and the assistant’s response to a safety question. |
| [Hosted Windows and Microsoft Edge](https://github.com/MA-Gill/airsential-ai/actions/runs/49347302238) | Both layouts passed on Windows Server 2025. The test blocked third-party tiles while checking the river overlay, feeds, questions and city switch. Narrow browser windows approximate a phone layout. We did not test a physical phone or a specific student laptop. |
| [Cloud integration](https://github.com/MA-Gill/airsential-ai/actions/runs/49218412138) | Kafka, Spark, HDFS, HiveServer2 and the private assistant ran together on a temporary runner. Inspect SPARK PASS, HIVE_EXPORT, HIVE_MULTISITE_PASS and LANGGRAPH_HIVE_PASS. |
| [Chatbot defects before repair](https://github.com/MA-Gill/airsential-ai/actions/runs/49217830755) | The assistant confused “least” with “most” and treated July as a location. The production retest returned 0.9 mm on 1 July for the minimum, 3.2 mm on 3 July for the maximum and 5.3 mm for the three-day sample. It declined a comparison before 1 July. |

The public function returned HTTP 200 for a valid POST, 405 for GET and 400 for an oversized question. The tests cover specific paths. Provider outages, unfamiliar phrasing and changing forecasts remain possible. No test establishes uptime or warning accuracy.

## Course outcomes

| DS422 outcome | Evidence to show in class |
| --- | --- |
| CLO1 · Explain the programming model | Draw the [architecture](guide.md). Explain Kafka offsets, Spark transformations and actions, a shuffle by key, and HDFS block storage. A MapReduce analogy maps each day to a site and value and reduces by summing. The implementation runs Spark. |
| CLO2 · Apply processing technologies | Open the completed run and identify the producer, checkpoint, Parquet output, DataNode restart and Hive SQL check. Explain why the browser receives a compact export. |
| CLO3 · Analyze and interpret data | Recalculate the duplicate example, compare regression with a baseline and use the confusion matrix to explain the missed days. |

## Conclusion and constraints

AirSential demonstrates how to trace an environmental estimate and test whether a calculation is credible. A small replay makes a duplicate easy to inspect. A separate multi-year study exposes the cost of relying on accuracy for rare events. This version has no continuous ingestion service, verified local inundation map or automated official warning feed. The dashboard links to the responsible agencies. Before expanding the prediction claim, we would need independent gauge matches, dated local flood observations, more catchments and out-of-period evaluation.

## Sources and reproducibility

- [Open-Meteo historical weather](https://open-meteo.com/en/docs/historical-weather-api), [weather forecast](https://open-meteo.com/en/docs), [air quality](https://open-meteo.com/en/docs/air-quality-api) and [GloFAS flood API](https://open-meteo.com/en/docs/flood-api). Original query links and units are in the exports.
- [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) for map tiles and [Natural Earth](https://www.naturalearthdata.com/downloads/10m-physical-vectors/10m-rivers-lake-centerlines/) for generalised river lines.
- [Model code](../analytics/study.py), [independent metric check](../analytics/check_study.py), [application code](../web/src/main.tsx), [assistant](../web/api/ask.js) and [cloud workflows](../.github/workflows). GitHub hosts the workflow evidence. Access follows the repository visibility settings.
