# AirSential AI

[![Cloud integration](https://github.com/MA-Gill/airsential-ai/actions/workflows/cloud-test.yml/badge.svg)](https://github.com/MA-Gill/airsential-ai/actions/workflows/cloud-test.yml)

A DS422 environmental analytics project for Pakistan and northern India. See [current progress](PROGRESS.md) for the dashboard, ML study, tested features and remaining work. The [cloud-only Codex brief](CLOUD_BRIEF.md) supersedes earlier instructions for Windows services.

[Architecture, five-minute demo and 30 viva answers](course/guide.md) · [Classroom notebook](course/classroom.ipynb)

## Demo status

| Required part | What is verified | What remains |
| --- | --- | --- |
| Kafka → Spark | [Historical replay](https://github.com/MA-Gill/airsential-ai/actions/runs/49201494684): 37 offsets, 36 unique records across six sites after checkpoint recovery. | Live producers have not been verified end to end. |
| HDFS → Hive | [Same cloud run](https://github.com/MA-Gill/airsential-ai/actions/runs/49201494684): DataNode restarted; Hive returned the site and regional summaries. | Recovery across private workspace shutdown or deletion has not been verified. |
| Private chatbot | Search that run for `LANGGRAPH_HIVE_PASS`: real Hive queries, cited dates and a previous-day comparison. | No persistent private demo session is confirmed. |
| Browser demo and public chatbot | [Browser tests](https://github.com/MA-Gill/airsential-ai/actions/runs/49194721598) covered desktop and mobile, errors and cited saved results; live provider data was checked separately in a cloud preview. | Public Vercel deployment and signed-out production checks are pending. |
| Spark analytics | [Classroom notebook](course/classroom.ipynb) uses a single modelled river series and a held-out year. | It is not a validated flood forecast or official warning. |

The most recent [main-branch repeat](https://github.com/MA-Gill/airsential-ai/actions/runs/49204865931) stopped during dependency download (HTTP 429), before it could run the tests. For class, open the passing logs above rather than relying on a fresh workflow to finish during a presentation.

## Run the check from a browser

1. Open [AirSential cloud integration](https://github.com/MA-Gill/airsential-ai/actions/workflows/cloud-test.yml) while signed in to GitHub.
2. Choose **Run workflow**, select **main** and run once. Use the standard hosted Linux runner within the included allowance. One test has a 15-minute timeout. Check your free usage before repeating it.
3. Open the run. Look for the summary and a green job result. To inspect the pipeline, open **pipeline** and expand **Test Kafka to Spark to HDFS to Hive**. Only a completed green check counts as a pass.

The runner creates its own disposable containers and HDFS directories. It stops after the test. No Windows software, checkout, downloads or background service are needed. Do not run the disposable test against existing storage. Never expose Kafka, HDFS or Hive ports publicly.

## What to show in class

| Step | Evidence | Meaning |
| --- | --- | --- |
| Source | HISTORICAL REPLAY | Three Lahore daily rainfall estimates from July 1–3, 2024. The log distinguishes a new archive request from the saved response. |
| Kafka | KAFKA rainfall-test | Offsets for three original messages plus a duplicate of day 3. |
| Spark | SPARK PASS | The second streaming query resumes from a checkpoint. Deduplication by site and day prevents double counting. |
| Hadoop HDFS | Live datanodes and directory listing | Bronze holds the four messages, Silver holds three unique daily values, Gold holds the aggregate. The test restarts the DataNode before Hive reads the data. |
| Hive | Beeline output | HiveServer2 reads external Parquet tables. The test compares the three-day total with an independent Python sum. |

The browser sample contained 0.9, 1.2 and 3.2 mm, giving **5.3 mm** in total. A refreshed archive may differ. This historical rainfall example tests data movement and arithmetic. It cannot establish river alignment, flood occurrence or predictive accuracy.

## Cloud design

Use a private, on-demand Codespace for development, training and an interactive demonstration, subject to remaining free quota. Save reproducible code and approved, compact outputs here. The dashboard and question answering service use those outputs and current provider data. Stop development resources after the session. A public map should never depend on an active development machine.

## Source

[Open-Meteo historical weather data, Lahore, 1–3 July 2024](https://archive-api.open-meteo.com/v1/archive?latitude=31.55&longitude=74.34&start_date=2024-07-01&end_date=2024-07-03&daily=precipitation_sum&timezone=Asia%2FKarachi), retrieved 13 December 2026, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The test converts daily values into replay events, adds one duplicate for verification and calculates the sum.
