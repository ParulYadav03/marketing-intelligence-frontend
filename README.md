# AI Marketing Intelligence Agent

The application accepts a synthetic marketing CSV, calculates campaign performance metrics, visualizes trends, and uses Gemini to generate data-grounded recommendations.

## What the app does

1. **Upload:** select a CSV file (maximum 5 MB).
2. **Analyze Campaign Data:** calculate KPIs, channel performance, campaign performance, and daily trends. This metrics step is deterministic; it does not call an LLM.
3. **Recommendations:** the backend sends the calculated metrics to Gemini and validates the generated recommendation response. There is no static recommendation fallback.
4. **Review and export:** approve, reject, or mark recommendations for later. Export includes all recommendations and their current statuses.
5. **Market strategy and budget:** the Strategic Recommendations screen calls the existing `POST /api/recommendations/icp` endpoint with the selected market and loaded analysis, and displays the returned ICP only in a collapsible right panel. Recommendation cards do not repeat ICP content. The panel shows explicit insufficient-data or API-error states. Its what-if simulator uses loaded analysis data only, applies a 0.8 diminishing-return factor to projected revenue, and makes no simulator API calls or budget changes. If no analysis exists for the selected market, it asks for a dataset instead of showing invented figures.
6. **Cross-market comparison:** open `/market-comparison` or choose **4. Market Comparison** in the sidebar to compare saved analyses across China, the United States, the United Kingdom (London), Chile, and any custom markets present in saved history. Cards, charts, synthesis, matrix values, and CSV export are calculated from saved analysis data; markets without a saved analysis remain explicitly empty. **5. Analysis History** retains saved-session reopen, comparison, and delete actions.

Recommendation decisions are stored by the backend in Supabase, scoped to the analysis and recommendation. They are loaded when the Recommendations screen opens and survive navigation and page reloads. Apply the `recommendation_decisions` table from the backend repository's `supabase/schema.sql` before using persisted decisions.

## CSV format and validation

Use these headers (case-insensitive):

```csv
date,campaign,channel,spend,revenue,clicks,conversions,impressions
```

Example:

```csv
2026-04-01,Spring Sale,Meta,1200,5400,3400,120,42000
```

- Every required header must be present, and the CSV must contain at least one data row.
- Dates must be valid. ISO dates (`YYYY-MM-DD`) are recommended.
- `spend`, `revenue`, `clicks`, `conversions`, and `impressions` must contain finite, non-negative numbers. Zero is valid; blank, non-numeric, non-finite, and negative values are rejected with row/column details.
- Invalid files are marked as unable to analyze in the upload screen; the backend independently validates CSV and JSON analysis requests.

The Upload step has a **View Sample CSV** control for downloading a valid synthetic example.

## Run locally

### Frontend

Requirements: Node.js and npm.

```powershell
npm install
Copy-Item .env.example .env
```

Set `VITE_API_URL` in `.env` to the backend URL. For a local backend, use:

```dotenv
VITE_API_URL=http://localhost:8000
```

`VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` are optional and used by the existing analysis persistence/restore flow. Recommendation review decisions are stored through the backend API. Never put `GEMINI_API_KEY` in the frontend environment.

Start the app:

```powershell
npm run dev
```

Vite prints the local URL, normally `http://localhost:5173`.

### Backend

Use the companion `marketing-intelligence-backend` repository. Its README has standalone environment, setup, run, and test instructions. The backend needs `GEMINI_API_KEY` to generate recommendations.

## Recommendation export

Export is available after at least one recommendation is approved. It includes every recommendation, including rejected and pending items, with these columns:

```text
title,channel,priority,status,spend,revenue,roas,action
```

`status` reflects the review decision (`Approved`, `Rejected`, `Later`, or `Pending`). ROAS is calculated from revenue divided by spend when it is not already provided.

Insights CSV exports mark dates as text so spreadsheet apps do not reformat them into clipped date cells.

## Tests and checks

Run from the frontend repository:

```powershell
npm test
npm run build
npm run lint
```

The frontend tests cover CSV validation/export, the review workflow and summary, route navigation and reset behavior, saved-analysis restore/loading, and cross-market comparison empty states, filters, rankings, CSV export, and market actions.
Frontend tests are organized under `tests/`; backend API tests are under `backend/tests/`.

Run backend tests from the backend repository's `backend` directory:

```powershell
python -m pytest -q
```

Backend tests use synthetic data and mocked Gemini responses; they do not require a live API key. A separate live smoke test is needed to demonstrate the configured Gemini integration.

## Synthetic-data demo outline

Upload the valid sample CSV, show the calculated Insights dashboard, continue to Gemini recommendations, review one recommendation as Applied and one as Rejected, leave one Pending, then export the CSV and verify the status column. Also show a deliberately invalid CSV being rejected and use **Start New Analysis** to reset the flow.
