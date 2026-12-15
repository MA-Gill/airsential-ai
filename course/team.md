# AirSential AI | Ten-minute group rehearsal

**University of Central Punjab · DS422 Big Data Analytics · 19 December 2026**

[Dashboard](https://airsential-ai.vercel.app/) · [Report and test evidence](report.md) · [Architecture and 30 viva questions](guide.md) · [Classroom notebook](classroom.ipynb)

For the redesigned dashboard, use the [updated live demo](live-demo.md) at slide 11. The original walkthrough below still works as an archive example.

Start the clock on the first word. One person should control the slides and the browser. Keep the dashboard open on Lahore before the presentation starts.

| Clock | Slides | Role | What to explain |
| --- | --- | --- | --- |
| 0:00–1:50 | 1–3 | A | Why rainfall and discharge differ, map and timestamps |
| 1:50–4:10 | 4–6 | B | Kafka, Spark, HDFS, Hive and duplicate handling |
| 4:10–6:35 | 7–9 | C | Training, MAE, precision and recall |
| 6:35–9:30 | 10–12 | D | Assistant, live demo and conclusion |
| 9:30–10:00 | — | Everyone | One short question or spare time |

These are speaking roles. Assign them to the people who know those parts best. For two presenters split after slide 6. For three split after slides 4 and 8. For five split after slides 3, 6, 8 and 10. Keep the slide times below.

## A · Start with Lahore

**1 · 0:00** “Assalam-o-Alaikum. We are presenting AirSential AI. Suppose it has barely rained in Lahore today. Can we conclude the nearby river is low? We cannot tell from local rain alone. Our project lets us examine both measurements and check where the numbers came from.”

**2 · 0:25** “Rainfall measures depth over time in millimetres. Discharge measures the volume of water passing a river point every second. Water can arrive from upstream. These numbers describe different things, and neither tells us which street is flooded. That is why the weather location and the river grid have separate selectors.”

**3 · 1:05** “This saved production screen shows Lahore on 15 December at 10:30 pm. It displayed 11.2 degrees Celsius and 0 millimetres of rain over the preceding 72 hours. When reading a live screen, check the time first. There are 16 preset weather locations and eight candidate flow grids. The blue markers identify model locations. Now imagine one daily reading arrives twice. How do we stop it changing the total?”

## B · Follow the repeated record

**4 · 1:50** “A Python producer sends readings to Kafka. Kafka keeps messages in order within a partition. Spark reads them and records its progress. HDFS stores the raw data, cleaned records and summaries. Hive gives us SQL to check those files. GitHub Actions runs this demonstration on a temporary cloud machine. Vercel serves a checked export. The browser also requests current estimates separately.”

**5 · 2:40** “Please look at the bars for Lahore. The first two days add to 2.1 millimetres. Adding the third gives 5.3. We deliberately sent 3.2 twice. Counting every message would give 8.5. The repeated message has a different Kafka offset but represents the same reading. Spark counts that reading once. We restarted the single DataNode and checked the stored result. Hive still returned 5.3.”

**6 · 3:30** “The separate pilot covers four sites in Pakistan and two in India. Six sites times three days times two measurements gives 36 unique readings. We sent 37 messages including one repeat. Each site has a rainfall group and a flow group, giving 12 groups. Separately, Spark removed 10,000 repeats from 1,010,000 synthetic rows in 7.88 seconds on one machine. To test prediction we used real archive data.”

## C · Defend the findings

**7 · 4:10** “We collected 3,653 daily model estimates at one grid near Lahore. We used 2015 through 2022 for training, 2023 for validation and 2024 for the final test. We kept dates in order. Inputs include yesterday’s flow, flow a week earlier and recent change. We calculated the 95th percentile for each month from training years only. Anything above that month’s threshold counts as an unusual day.”

**8 · 5:00** “Linear regression predicts a number. Our simple competitor just repeats yesterday’s flow. Mean absolute error measures how far a prediction is from the target on average. A prediction of 10 too high and one of 10 too low each count as 10. The simple forecast averaged 15.609 cubic metres per second of error. Regression averaged 22.438. The simple forecast won by 6.829 on this test.”

**9 · 5:45** “The linear support vector machine asks whether tomorrow will exceed our monthly threshold. It got 364 of 366 days right. That sounds excellent until we examine the five unusual days. It found three and missed two. All three flags were correct, so precision was 100 percent. Recall was three divided by five, or 60 percent. Now let us see how a user can check an answer.”

## D · Demonstrate the assistant and close

**10 · 6:35** “The public assistant matches short questions to known examples. It uses the selected readings or a checked historical export. In our private cloud test, a separate LangGraph workflow queried HiveServer2 directly. We checked the same dated Madhopur result through both paths. The assistant can show its source. It cannot certify that crossing a river is safe.”

**11 · 7:20** Switch to the preloaded website. Keep the pointer still as you read each value.

| Clock | Action | What to say |
| --- | --- | --- |
| 7:20–7:45 | Open Overview with Lahore selected. Read the time and 72-hour total. | “This is the provider’s estimate for the selected point. The total covers completed hours.” |
| 7:45–8:10 | Open River flow. Read the selected grid, one date and its value. | “Here the unit changes to cubic metres per second. This is a modelled daily mean at a separate grid.” |
| 8:10–8:35 | Open Ask AirSential. Choose Lahore archive. Ask **Which day had the least rain?** | “The three days total 5.3 mm. The lowest is 0.9 mm on 1 July 2024.” |
| 8:35–8:55 | Choose Six-site archive example. Point to the source link. | “Madhopur on 2 July 2024 UTC gives 105.41 cubic metres per second. The link identifies the source.” |

**12 · 8:55** “Two checks changed our conclusions. Counting a repeat would inflate rainfall by 3.2 millimetres. Looking only at accuracy would hide two missed high days. To evaluate real warnings we would need verified local gauges and recorded floods. Thank you. We welcome your questions.”

**If asked about scale** — The [million-row test](https://github.com/MA-Gill/airsential-ai/actions/runs/49347650989) used two Spark threads on one machine. Its timer started after Spark startup and included generating synthetic data, writing and reading Parquet, deduplication, grouping and checking 1,000 totals. This does not measure the whole Kafka-to-Hive system.

## Backup plan

- If the weather panel is unavailable, say “The provider is unavailable, so I will use a dated example.” A dash means missing data. Never read it as zero.
- If tiles are blank, use the city and river selectors. If Wi-Fi fails, show the saved weather screen on slide 3, the chart on slide 5 and the cited answer on slide 10. Keep an offline presentation copy available for class.
- If context is lost, choose **Lahore archive** again before the follow-up. If the clock passes 8:35, skip directly to **Six-site archive example**.
- If asked for proof, open the [cloud run](https://github.com/MA-Gill/airsential-ai/actions/runs/49218412138) in a signed-in browser. Find **SPARK PASS**, **DataNode restarted**, **HIVE_MULTISITE_PASS** and **LANGGRAPH_HIVE_PASS**. Keep private account details off the projector.

## Group practice

1. Explain mm and m³/s, the two selectors, and current versus historical values without notes.
2. Draw the pipeline from memory. Each person explains one handoff. Ask why a different Kafka offset can represent the same reading.
3. Write TP = 3, FP = 0, FN = 2, TN = 361. Compute all four classification metrics by hand. One more missed high day would lower recall to 40%.
4. Time the 95-second demo. Ask someone to announce “Internet down” and practise switching to screenshots.
5. Swap roles and answer two random questions each from the [viva guide](guide.md). Repeat the full presentation without stopping. Stop at 9:30.

**Roman Urdu memory cue** — “Barish millimetres mein, darya ka bahaao cubic metres per second mein. Duplicate ko aik dafa ginna hai. Paanch high-flow dinon mein se teen milay aur do reh gaye. Isi liye recall 60% hai.”
