# AirSential cloud verification • 13 December 2026

## What ran

The integration job runs on a temporary GitHub-hosted Linux runner with 2 CPUs and 8 GB RAM on the standard private-repository tier. It downloads test dependencies into the remote job. It does not install anything on the Windows computer. The browser only needs to display GitHub. When the job exits, it removes its containers and the hosted runner is discarded. Logs remain available subject to GitHub retention.

The [first run](https://github.com/MA-Gill/airsential-ai/actions/runs/49076558416) fetched archived Lahore data online. A Kafka producer sent one JSON message per day and intentionally repeated July 3. The logs recorded offsets 0, 1, 2 and 3 on partition 0. The Spark streaming job resumed with its previous checkpoint. The raw table retained all four messages, and Silver kept three unique site-days. HDFS stored the Bronze, Silver and Gold data plus the checkpoint.

| Lahore, local date | Rainfall | Included in total |
| --- | ---: | --- |
| 1 July 2024 | 0.9 mm | Yes |
| 2 July 2024 | 1.2 mm | Yes |
| 3 July 2024 | 3.2 mm | Yes |
| 3 July 2024 repeated | 3.2 mm | No |

Adding all four would give 8.5 mm. The expected result was **5.3 mm**. Spark and a separate Python calculation both returned 5.3. HiveServer2 read the HDFS Parquet result using Beeline. It returned `Lahore,3,5.3` and its July 2 filter returned `Lahore,2024-07-02,1.2`. This shows recovery of a query and removal of an intentional duplicate. It does not prove cluster-wide fault tolerance. A site-day key only works for this daily example. Real-time records need source, station, variable, timestamp and a policy for revisions.

The first job reported a DataNode shutdown warning, so that job alone was insufficient to establish a clean restart. The follow-up test adds a container init process, checks that the old DataNode is gone and requires a different process ID before repeating the Hive query.

## Verified follow-up

[Run 2](https://github.com/MA-Gill/airsential-ai/actions/runs/49076865131) completed successfully on commit [5e232cc](https://github.com/MA-Gill/airsential-ai/commit/5e232ccfa54365b7d4ea7bf31ee8165890c8a6aa). The runner downloaded the three historical values again. It verified that the old DataNode process exited, detected the change from PID 3479 to 4886, confirmed one live DataNode and read the same 5.3 mm from Hive after restart.

The [assistant test](assistant/archive_check.py) trains a small linear SVM on character features to distinguish questions about totals, days and sources. It reads Hive output and formats the answer with its date and source. It passed 10 scripted checks including rainfall questions in English, Urdu and Roman Urdu, a day count, source lookup, rejection of unsupported requests and missing data. These checks do not measure general language accuracy. The prototype only knows this fixed Lahore archive slice. Its guard checks are incomplete and it must not be presented as a live advisor. The production assistant needs proper location/time validation, held-out examples, source retrieval and a deployed interface.

Neither run trained a flood model, loaded a full historical corpus or tested a deployed website. The single DataNode restart check covers the lifetime of one runner. It does not establish that data will survive deletion of that runner. The workflow log includes a Node runtime deprecation notice for the checkout and Python setup actions. Upgrade their major versions and retest before depending on them long-term.

## Browser checks

All four requests returned JSON in a browser on 13 December 2026. Current and forecast responses change over time. These checks establish data access only. A Vercel deployment still needs separate browser, cross-origin and freshness tests.

| Provider request | What appeared |
| --- | --- |
| [Lahore weather](https://api.open-meteo.com/v1/forecast?latitude=31.55&longitude=74.34&current=temperature_2m,precipitation&timezone=Asia%2FKarachi) | Timestamped temperature and precipitation estimates, with units |
| [Lahore air quality](https://air-quality-api.open-meteo.com/v1/air-quality?latitude=31.55&longitude=74.34&current=pm2_5,us_aqi&timezone=Asia%2FKarachi) | PM2.5 and US AQI, including the time zone |
| [Weather archive](https://archive-api.open-meteo.com/v1/archive?latitude=31.55&longitude=74.34&start_date=2024-07-01&end_date=2024-07-03&daily=precipitation_sum&timezone=Asia%2FKarachi) | Three days of rainfall estimates matching the cloud test |
| [River grid sample](https://flood-api.open-meteo.com/v1/flood?latitude=31.62&longitude=74.28&daily=river_discharge&forecast_days=3) | Three daily modelled discharge values in m³/s. River identity unverified. |

Data from [Open-Meteo](https://open-meteo.com/en/licence), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The replay converts daily values to events and inserts a deliberate duplicate. Never infer a safety warning or inundated area from this example.

## How to present it

Open the workflow summary and then its pipeline logs. Explain that Kafka delivers the events, Spark processes and deduplicates them, HDFS stores the files and Hive lets a user query the result. Point to the repeated day and explain why a checkpoint cannot by itself prevent the same real-world measurement appearing under a new offset. Show the independent sum.

## Hosting boundaries

The planned data engineering lab uses a private on-demand Codespace. Shut it down after a working session. Keep the code, compact exports and reproducible data instructions in the private repository. Monitor both compute and storage. The public Vercel site will use current provider APIs and versioned aggregate data. As the pipeline stops between runs, published dataset timestamps must remain visible. Training or continuously running brokers on the user's laptop are outside scope.

[GitHub included usage](https://docs.github.com/en/billing/reference/product-usage-included) and [Codespaces metering](https://docs.github.com/en/billing/concepts/product-billing/github-codespaces).
