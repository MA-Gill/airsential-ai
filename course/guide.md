# AirSential AI | DS422 classroom guide

University of Central Punjab · M Ammar Gill · 19 December 2026

[Use the ten-minute group script](team.md) or keep the five-minute version below as a backup. See the [full report and tests](report.md).

### What question does the project answer?

If a daily rainfall reading arrives twice, can we still report the right total? And if a classifier is correct on over 99% of days, how many unusual days can it miss? Each question has a measured answer.

## System architecture

```mermaid
flowchart TD
  A[Open-Meteo archive or saved sample] --> B[Python producer]
  B --> C[Kafka rainfall-test]
  C --> D[Spark Structured Streaming]
  D --> E[HDFS Bronze events]
  E --> F[Spark deduplication and sum]
  F --> G[HDFS Silver and Gold Parquet]
  G --> H[HiveServer2 external tables]
  H --> I[Beeline CSV]
  I --> J[Archive answer tests]
  I --> K[Check saved replay]
  L[GloFAS daily archive] --> M[Spark MLlib study]
  M --> N[Saved metrics]
  K --> O[Dashboard]
  N --> O
  P[Weather, air and flow APIs] --> O
  O --> Q[Question classifier]
  Q --> R[Answer using selected data]
  O --> R
```

The cloud test runs the left side on a temporary Linux machine. The browser reads compact saved results and fetches current estimates separately. It never needs access to HDFS or the Kafka broker. The [public website](https://airsential-ai.vercel.app/) is live. The six-site pipeline runs on demand.

## Five-minute demonstration

**0:00–0:35 · State the problem.** “A repeated rainfall report can make a storm look much larger. I’ll show how we catch one duplicate, then test whether a model can identify unusual river flow.” Open the [cloud run](https://github.com/MA-Gill/airsential-ai/actions/runs/49218412138) in a signed-in browser. Keep the [notebook](classroom.ipynb) and [study results](../web/src/study.json) open in separate tabs.

**0:35–1:30 · Trace July 3.** In the pipeline job find the Kafka offsets and SPARK PASS. “The rainfall values for July 1–3 in Lahore were 0.9, 1.2 and 3.2 millimetres. I sent July 3 twice. Adding all four gives 8.5 mm. Spark uses an event ID based on site and date to count that daily total once. The corrected sum is 5.3 mm.” Show HIVE_EXPORT. The date and units matter.

**1:30–2:10 · Explain storage.** “The raw layer preserves the four messages. The clean layer contains three daily rows. The summary layer contains one row. Hive reads the Parquet files through external tables.” Show the DataNode restart and the final Hive result. The test demonstrates recovery after a restart on one node. It cannot prove multi-node fault tolerance.

**2:10–3:00 · Show the interface.** Open the public dashboard, choose Lahore, inspect the local time, open Pipeline and move the replay slider. Ask “Lahore archive” and follow the source link. Change the weather city to Amritsar. Select the river point separately. If the website is unavailable, show the [browser checks](https://github.com/MA-Gill/airsential-ai/actions/runs/49218412148), [rain data](../web/src/replay.json) and [assistant logic](../web/src/main.tsx) and identify these as saved evidence.

**3:00–4:15 · Test the forecast.** “I used 3,653 daily modelled discharge values from 2015 to 2024 near Lahore. I kept the final year separate. Repeating yesterday’s value had an average absolute error of 15.609 cubic metres per second. Linear regression had an error of 22.438. For this test I would keep the simpler forecast.” Show the [model run](https://github.com/MA-Gill/airsential-ai/actions/runs/49078283655).

**4:15–5:00 · Defend the limitations.** “The SVM found three of five high days. It missed two despite 99.45% accuracy. This is why I report recall. A high modelled flow alone cannot establish that a neighbourhood flooded. To evaluate real floods I would need matching gauge data and independently recorded events.”

## How to read the data

| Field | Meaning | Important limit |
| --- | --- | --- |
| site and day | Location and local calendar date for daily rain | One daily amount per key in this replay |
| mm | Estimated daily precipitation in millimetres | A missing value cannot be treated as zero |
| n_days, total_mm | Count of distinct days and sum of daily rain | Compare with the independent sum |
| PM2.5, PM10 | Particle mass concentration in µg/m³ | US AQI is a separate index |
| grid, distance | Forecast coordinates and distance in km to a mapped line | Proximity alone cannot validate a station |
| river_discharge | Modelled daily discharge in m³/s | Neither a water depth nor a flood extent |
| thresholds | Training-period monthly 95th percentiles | Research labels for one grid cell |
| tp, fp, tn, fn | Counts for the high-flow classification | Always show the count of actual high days |

## 30 viva questions

| Question | Short answer |
| --- | --- |
| 1. Why big data tools for only four messages? | Four events make a duplicate easy to check by hand. Separately, [Spark processed 1,010,000 synthetic rows](https://github.com/MA-Gill/airsential-ai/actions/runs/49347650989) on one machine, removing 10,000 duplicates. |
| 2. Where are the three Vs? | Volume grows with sites and history, velocity comes from incoming reports, and variety comes from JSON, geographic lines and Parquet tables. |
| 3. What does a producer do? | It sends the rainfall records to Kafka. |
| 4. What is a topic? | A named stream where Kafka stores messages. |
| 5. What is a partition? | An ordered part of a topic that a consumer can read independently. |
| 6. What is an offset? | A message position within one partition. |
| 7. Can two offsets hold the same reading? | Yes. A retry can create a second message for the same day. |
| 8. What does a checkpoint store? | Progress that helps a streaming query resume after a stop. |
| 9. Why deduplicate separately? | Checkpoints track stream progress. Two different offsets can describe the same event. |
| 10. What if a daily amount gets corrected? | Add revision time and keep the latest valid version. The replay only tests identical duplicates. |
| 11. What is HDFS? | A file system that can distribute data blocks across machines. |
| 12. What does the NameNode manage? | The file namespace and block locations. |
| 13. What does the DataNode store? | The actual file blocks. |
| 14. What did the restart prove? | Hive could read the files after the DataNode restarted. There was one DataNode. |
| 15. Why Parquet? | Queries can read selected columns from a compressed columnar layout. |
| 16. What does Hive add? | A SQL interface and table definitions over stored files. |
| 17. Why external tables? | Spark writes the files and Hive describes how to read them in place. |
| 18. How does this relate to MapReduce? | Map each row to a site and value, group by key and reduce by summing. The implementation uses Spark. |
| 19. Where does a shuffle happen? | When records with the same grouping key must move to the same partition. |
| 20. What is lazy evaluation? | Spark plans transformations and performs work when an action needs a result. |
| 21. Why three data layers? | Raw records support audits, clean records support analysis, summaries support quick queries. |
| 22. Why split by time? | Future days must stay out of training to mimic prediction. |
| 23. What is persistence? | Predict that tomorrow will have today’s flow. |
| 24. What does MAE measure? | Average absolute prediction error in the original units. |
| 25. What does the SVM classify? | Whether next-day simulated flow exceeds the monthly research threshold. |
| 26. What was precision? | Three correct high predictions out of three, or 100% in the 2024 test. |
| 27. What was recall? | Three out of five actual high days, or 60%. |
| 28. What was F1? | The harmonic mean of precision and recall was 0.75. |
| 29. How does the assistant answer? | It matches the question to examples and fills an answer using the chosen readings or saved archive. It can misread unfamiliar wording. |
| 30. Can it issue official warnings? | No. The app links to the relevant agencies. The study has no verified inundation labels. |

## Browser troubleshooting

Use a current Edge or Chrome browser on Windows. If the live panel is unavailable, check the time and connection, then refresh once. If tiles are blocked, use the city list and river selector. If an API is down, show the dated replay. If a GitHub link returns 404, check that you signed in to the account with private repository access. Keep private account details out of projected screens.
