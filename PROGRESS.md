# AirSential • development handoff

All work lives in this repository. Windows users need a browser. Do not clone to the owner's laptop or run services there. This is an educational prototype.

## 15 December update

[Fresh pipeline evidence and updated classroom route](course/live-demo.md). The eight-grid cloud sample passed Kafka, Spark checkpoint recovery, HDFS and Hive checks. The deployed data is a reviewed snapshot. The river panel uses 29,224 historical grid-days for monthly comparisons. The model evaluation still covers one grid. The assistant supports selected Urdu and Roman Urdu questions and next-day flow follow-ups.

## Classroom release · 14 December 2026

[Ten-minute script](course/team.md) · [Full report and test evidence](course/report.md) · [Viva guide](course/guide.md). The 12-slide editable presentation with speaker notes is stored separately in the owner’s private workspace. The [public dashboard](https://airsential-ai.vercel.app/) passed hosted Chromium and Edge checks. The cloud integration rerun passed after adding a verified connector fallback. Both years of the Spark ML study reproduced. The million-row Spark experiment uses synthetic data only.

## Working code

- [React/TypeScript dashboard](web/src/main.tsx) with weather, air, a river grid selector, a map, study results, and the historical replay. [Browser check](https://github.com/MA-Gill/airsential-ai/actions/runs/49150887014) tests 1440 and 390 px Chromium, including unavailable basemap tiles. It uses a test middleware for the Vercel function.
- [Ask AirSential](web/api/ask.js) classifies short questions in English, Urdu and Roman Urdu. The UI renders answers from the selected readings and archive. This first version uses character similarity. Follow-ups can retrieve the wettest day from the Lahore archive, compare the last two days, or compare yesterday’s rainfall with the preceding day after a rainfall question. Clear chat resets this context. The 15 additional intent checks are a development test set. They do not measure general conversational accuracy. Named location checks cover listed places and common English location phrases only.
- [Spark model run](https://github.com/MA-Gill/airsential-ai/actions/runs/49078283655) with 3,653 daily simulated flow values. The baseline won on 2024 MAE (15.609 vs 22.438 m³/s). The SVM had F1 0.75 but missed 2 of 5 high days. Use [the notebook](course/classroom.ipynb) to explain the results.
- [Geography](analytics/geography.py) uses generalized [Natural Earth 1:10m rivers](https://www.naturalearthdata.com/downloads/10m-physical-vectors/10m-rivers-lake-centerlines/). Eight candidate points met proximity checks. This is not gauge validation. Missing rivers and tributaries require better source coverage.
- [Cloud integration](.github/workflows/cloud-test.yml) uses an ephemeral GitHub runner. The repeatable test checks fresh and historical batches against Hive, not a continuously operating cluster. The [export check](https://github.com/MA-Gill/airsential-ai/actions/runs/49150887003) verified three daily values and their sum against the published replay. See [verification](VERIFICATION.md).

## Remaining before full release

1. Use the published private Codex Cloud environment for MA-Gill/airsential-ai. Read CLOUD_BRIEF.md, this file and the PR history before proceeding. Keep free-only use and remote execution. Never run the disposable integration script against persistent storage.
2. Set up an on-demand private dev environment with durable storage across separate hosted sessions. The eight-grid job runs on demand with temporary resources. Confirm matching channels against independent gauge data.
3. Complete the private read-only Hive assistant, evidence retrieval, reliable follow-ups, robust date/location control, official bulletin validity handling, and further multilingual evaluation. Improve regional coverage without making safety claims.
4. Recheck the public site after each release and before class. Keep the Vercel root set to web and keep course materials private.
5. Before class, rehearse the 95-second demo and review the dated screenshots.

## Reproduction

In a remote workspace run npm ci, npm test, npm run build and node test/smoke.mjs from web after installing the Playwright Chromium headless shell. Production uses the server function under web/api. Plain Vite development alone does not serve that endpoint. The workflow handles the server for smoke tests. Cloud model checks are in .github/workflows/study.yml. Record the provider's retrieval date because archives may be revised.

## Vercel release check

The site is [live on Vercel Hobby](https://airsential-ai.vercel.app/) from the main branch, root web. On 14 December 2026, [signed-out desktop and mobile tests](https://github.com/MA-Gill/airsential-ai/actions/runs/49216970705) passed for weather, air quality, river estimates, river markers and lines, city changes, the Hive archive, source links and chat follow-ups. Screenshots from this run intentionally omit the third-party base layer. [Separate tests](https://github.com/MA-Gill/airsential-ai/actions/runs/49217098558) confirmed real map imagery and API status codes.

To test the public deployment from a remote workspace, run the following commands.

```sh
cd web
npm ci
npx playwright install chromium --only-shell
node test/release.mjs https://airsential-ai.vercel.app
```

This checks the real function, live Lahore weather and air quality, the Ravi grid, OpenStreetMap imagery, and the Hive replay with a follow-up in signed-out desktop and mobile browser contexts. It does not stub provider responses. A failing live check is a reason to check each provider and the deployment log. If repository access is unavailable, [Vercel CLI deployment](https://vercel.com/docs/projects/deploy-from-cli) is a manual fallback from `web` in an authenticated remote workspace; it does not create a GitHub repository, but it is not automatic deployment from `main`.

The [post-deployment verification](https://github.com/MA-Gill/airsential-ai/actions/runs/49218412148) supersedes the original preview checks. It covers the live Vercel endpoint, archive routing, map imagery and date handling.

## Six-site historical pilot

Captured 36 real Open-Meteo records (three dates, 1–3 July 2024, six sites and two measures) from twelve bounded public requests on 14 December 2026 UTC. The sample and exact request URLs, returned grid coordinates, retrieval time and raw response hashes are in [the archive](integration/evidence/multisite-2024-07.json). To request a new candidate without overwriting recorded evidence: `python integration/multisite_source.py /tmp/airsential-new-candidate.json`. Open-Meteo attributes the modelled series under CC BY 4.0; see [historical weather](https://open-meteo.com/en/docs/historical-weather-api) and [GloFAS river discharge](https://open-meteo.com/en/docs/flood-api). The precipitation measure is local-day total precipitation (not necessarily exclusively liquid rain). River discharge is a UTC daily rate; the two day windows are not directly aligned. Not gauge data, flood occurrence labels or live ingestion. Grid coordinates match the project's candidate registry, not official stations; Taunsa's low values in particular should not be used to describe the real Indus channel without independent validation.

The extended disposable integration test retains the original Lahore rain replay and adds a separate Kafka topic and HDFS path for the six-site sample. It checks Spark checkpoint reuse and one duplicate, then reconciles the distinct site, measurement and date groups against Hive/Beeline after the DataNode restarts. No material from this run replaces the still-current verified Lahore dashboard export. Expected counts are 37 Kafka messages for 36 unique pilot events, 12 site/metric groups and four regional/metric groups. The source capture and five local validation tests passed; cloud integration evidence is still required.

The [first full six-site GitHub Actions run](https://github.com/MA-Gill/airsential-ai/actions/runs/49184604982) passed: 37 messages in the pilot topic, 36 unique records after checkpoint recovery, 12 site/metric groups and four regional/metric groups after HDFS DataNode restart. Beeline returned 105.41 m³/s modelled discharge for Madhopur on 2 July 2024 UTC. The public assistant's explicit “Pilot archive:” mode uses a compact export of those verified groups and one exact daily reading. CI checks that the export matches the Beeline result. The assistant will not substitute another date, site or metric, and it does not use this archive to assess safety.

The dashboard and cited pilot answer passed [browser CI](https://github.com/MA-Gill/airsential-ai/actions/runs/49187967135). A repeat integration job stopped before starting Spark because Ivy could not resolve its pinned Kafka connector. The runner now uses a SHA-256 lock of the same Maven Central JAR versions that resolved in the successful run. No dependency versions or historical measurements changed. A new clean runner must pass before this release is approved.

## Private Hive assistant

The classroom CLI uses a local LangGraph workflow to route supported historical questions, retrieve a single Hive row using a fixed parameterized SELECT, and render a dated answer with its source. It connects only to loopback HiveServer2. It uses no hosted model and submits no classroom questions outside the runner. The demo user is the existing disposable Hive service user; a persistent deployment would need properly enforced read-only credentials.

Try `python -m assistant.hive_assistant` in the remote environment while the pilot Hive table is available. Ask `Madhopur discharge on 2024-07-02`, then `compare with the previous day`. The bounded language patterns include examples like `Lahore barish 2024-07-03` and `Lahore بارش ۲۰۲۴-۰۷-۰۳`. Questions about street safety, unverified warnings or invented readings do not query Hive. This classroom tool does not fetch current bulletins or make safety recommendations.

The cloud integration workflow runs a live HiveServer2 acceptance test. Without the service, run the unit tests against the checked archive: `python -m unittest assistant.test_hive_assistant`. The Vercel-facing assistant uses a saved export independently.

### Integration run history

- [Current main-branch integration](https://github.com/MA-Gill/airsential-ai/actions/runs/49218412138) passed after the HTTP 429 fix.

- [Passing cloud integration](https://github.com/MA-Gill/airsential-ai/actions/runs/49201494684) at `dc8f8ed`: the full historical pipeline and the private LangGraph assistant both ran against real HiveServer2. In the pipeline log, search for `HIVE_MULTISITE_PASS` (36 unique archive rows) and `LANGGRAPH_HIVE_PASS` (Madhopur 105.41 m³/s on 2 July 2024 UTC, previous-day comparison, and Lahore 3.2 mm on 3 July 2024 local day).
- [First default-branch repeat](https://github.com/MA-Gill/airsential-ai/actions/runs/49204865931): no matching cache was restored, and Maven Central returned HTTP 429 during the connector download. That attempt stopped before starting the pipeline. It neither reran nor contradicted the earlier Hive results.
- Classroom fallback: use the passing run's pipeline log and the public dashboard's saved **Six-site archive example** on the public deployment. Identify both as historical evidence, not a running cluster. Persistent recovery and public deployment are separate acceptance checks.
