# AirSential • development handoff

All work lives in this repository. Windows users need a browser. Do not clone to the owner's laptop or run services there. This is an educational prototype.

## Working code

- [React/TypeScript dashboard](web/src/main.tsx) with weather, air, a river grid selector, a map, study results, and the historical replay. [Browser check](https://github.com/MA-Gill/airsential-ai/actions/runs/49150887014) tests 1440 and 390 px Chromium, including unavailable basemap tiles. It uses a test middleware for the Vercel function.
- [Ask AirSential](web/api/ask.js) classifies short questions in English, Urdu and Roman Urdu. The UI renders answers from the selected readings and archive. This first version uses character similarity. Follow-ups can retrieve the wettest day from the Lahore archive, compare the last two days, or compare yesterday’s rainfall with the preceding day after a rainfall question. Clear chat resets this context. The 15 additional intent checks are a development test set. They do not measure general conversational accuracy. Named location checks cover listed places and common English location phrases only.
- [Spark model run](https://github.com/MA-Gill/airsential-ai/actions/runs/49078283655) with 3,653 daily simulated flow values. The baseline won on 2024 MAE (15.609 vs 22.438 m³/s). The SVM had F1 0.75 but missed 2 of 5 high days. Use [the notebook](course/classroom.ipynb) to explain the results.
- [Geography](analytics/geography.py) uses generalized [Natural Earth 1:10m rivers](https://www.naturalearthdata.com/downloads/10m-physical-vectors/10m-rivers-lake-centerlines/). Eight candidate points met proximity checks. This is not gauge validation. Missing rivers and tributaries require better source coverage.
- [Cloud integration](.github/workflows/cloud-test.yml) uses an ephemeral GitHub runner. The repeatable test checks a historical batch against Hive, not a continuously operating cluster. The [export check](https://github.com/MA-Gill/airsential-ai/actions/runs/49150887003) verified three daily values and their sum against the published replay. See [verification](VERIFICATION.md).

## Remaining before full release

1. Establish a private Codex Cloud environment for MA-Gill/airsential-ai. Read CLOUD_BRIEF.md, this file and the PR history before proceeding. Keep free-only use and remote execution. Never run the disposable integration script against persistent storage.
2. Set up an on-demand private dev environment with persistent HDFS and Hive state and a multi-site ingestion job. Confirm weather and river pipelines with a reproducible geographically validated sample, fresh monitoring logs, and measured records.
3. Complete the private read-only Hive assistant, evidence retrieval, reliable follow-ups, robust date/location control, official bulletin validity handling, and further multilingual evaluation. Improve regional coverage without making safety claims.
4. Use a personal Vercel Hobby project only. Set root to web, framework to Vite, build command to npm run build, install to npm ci, output to dist. Verify /api/ask, live data, real map loading, phone layout and signed-out access on the deployed domain. No verified deployment yet.
5. Finish course report, editable presentation with notes, and an updated [demo and viva guide](course/guide.md). Use only measured evidence. Keep private course documents outside web.

## Reproduction

In a remote workspace run npm ci, npm test, npm run build and node test/smoke.mjs from web after installing the Playwright Chromium headless shell. Production uses the server function under web/api. Plain Vite development alone does not serve that endpoint. The workflow handles the server for smoke tests. Cloud model checks are in .github/workflows/study.yml. Record the provider's retrieval date because archives may be revised.

## Vercel release check

Use the existing AirSential repository. Import it from the installed GitHub integration (not Vercel's third-party URL clone flow), set the root to `web`, and stay on the personal Hobby scope. `web/vercel.json` records Vite, `npm ci`, `npm run build`, and `dist`. The `web/api` directory must be included: a static-only upload of `dist` cannot serve Ask AirSential.

After deployment, run the following **from a remote workspace with public network and Chromium access**:

```sh
cd web
npm ci
npx playwright install chromium --only-shell
node test/release.mjs https://YOUR-DEPLOYMENT.vercel.app
```

This checks the real function, live Lahore weather and air quality, the Ravi grid, OpenStreetMap imagery, and the Hive replay with a follow-up in signed-out desktop and mobile browser contexts. It does not stub provider responses. A failing live check is not a confirmed rollout. If repository access is unavailable, [Vercel CLI deployment](https://vercel.com/docs/projects/deploy-from-cli) is a manual fallback from `web` in an authenticated remote workspace; it does not create a GitHub repository, but it is not automatic deployment from `main`.

Pre-deployment check (14 December 2026, Pakistan time): the production Vite build passed at 1440 px and 390 px in a remote Chromium browser. Real Open-Meteo weather, air quality and Ravi/Lahore GloFAS readings and OpenStreetMap map tiles rendered. The Apache Hive archive replay and cited follow-up passed. A loopback HTTP adapter ran the actual `web/api/ask.js` handler (POST 200, GET 405, oversized question 400); this is not yet evidence of Vercel hosting or platform routing.
