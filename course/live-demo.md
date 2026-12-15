# AirSential | Updated classroom demo for 19 December

This 95-second route replaces the live portion of slide 11. Keep the screenshot on slide 3 as the dated 15 December example. The live interface has since changed.

| Clock | Show | Explain |
| --- | --- | --- |
| 7:20–7:35 | Overview → Lahore | Read the local timestamp. The colour strips under the seven daily forecasts compare temperature ranges on one scale. |
| 7:35–8:00 | River flow → Ravi · Lahore | The orange marker selects the forecast grid. Read the first UTC day, its discharge and historical monthly median. Compare with the 95th percentile. No neighbourhood flooding conclusion follows from a model grid. |
| 8:00–8:25 | Pipeline → Cloud run | We fetched temperature and daily modelled discharge for eight grids, so we expected 16 unique rows. We sent one repeat after restarting the consumer. Kafka offsets 0 through 16 give 17 messages. Spark retained 16 readings. Hive verified every value after a DataNode restart. |
| 8:25–8:55 | Ask AirSential → Cloud run → Seasonal comparison → And tomorrow? | The first answer uses a dated Hive snapshot. The second uses the selected river grid and live forecast. The follow-up advances by one forecast day. Show the source and close the panel. |

If the network fails, use slides 3, 5 and 10 as dated examples. For questions about the actual job, use [the successful cloud run](https://github.com/MA-Gill/airsential-ai/actions/runs/49602364248). Look for **KAFKA airsential-live**, **DataNode restarted**, and **LIVE_EXPORT**.

## Three answers to practise

**Does every visitor start a Kafka job?** No. The current estimates come from Open-Meteo. An on-demand cloud job samples eight locations into a separate Kafka topic and saves its verified results. The Pipeline panel checks GitHub for run status every two minutes while open. Its dated result changes only when we publish a reviewed export.

**Why do the study and river panel have different thresholds?** The river panel compares a forecast with the same month in the complete 2015–24 grid history. Its median uses the upper middle daily value and its 95th percentile uses the nearest rank. Eight grids each have 3,653 daily values. The machine learning study uses only the Lahore grid and learns its thresholds from 2015–22, keeping 2023 and 2024 separate for evaluation.

**What does the 6.34-second figure measure?** The timer started after the provider requests, with Spark already running. It includes Kafka publishing, streaming, checkpoint recovery, Parquet writing and file enumeration. Hive verification and service startup are outside the timer. The separate 7.88-second synthetic experiment tested a different workload.

## Questions to try

- “Darya ka muqabla” followed by “Kal ka bahao”
- “دریا کا موازنہ” followed by “کل کا بہاؤ”
- “Lahore archive” followed by “Which day had the least rain?”

The assistant has a limited question classifier with selected multilingual replies. The site links to official information. It cannot verify an active local bulletin or issue evacuation instructions.

## Recovery evidence

In the [container replacement test](https://github.com/MA-Gill/airsential-ai/actions/runs/49603253000), the job stopped the HDFS services, removed the Hive container and attached the same new Docker volume to a replacement. It repeated the Hive query without formatting, recreating tables or reimporting data. All 16 fresh rows matched. Search for **RECOVERY_PASS**. The volume lasts for the hosted job, so this test does not establish persistence between separate runners.

[Classroom screenshots](https://github.com/MA-Gill/airsential-ai/actions/runs/49604157674) · [Windows Edge verification](https://github.com/MA-Gill/airsential-ai/actions/runs/49604157618) · [Public release checks](https://github.com/MA-Gill/airsential-ai/actions/runs/49603995775). The classroom-screens artifact is retained for seven days after the run.
