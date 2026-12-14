# AI Marketing Intelligence Agent (Frontend)

React + Vite frontend for the **AI Marketing Intelligence Agent**.  
It provides a guided flow to upload marketing CSV data, view insights, get AI recommendations, and export recommendations.

## Features

- **Guided 3-step flow**: Upload → Insights → Recommendations
- **CSV upload UI** with validation (CSV only, max 5MB) and sample CSV download
- **AI insights dashboard** (KPIs + charts) from analyzed campaign data
- **AI recommendations** with priority/impact and apply tracking
- **Export recommendations CSV** (all / applied only) with `Status` column
- **SPA routing** (React Router) with Vercel refresh support (`vercel.json`)
- **Supabase persistence** (uploaded file, analysis, applied recommendation state) with local cache fallback
- **User-friendly error handling** (invalid file, network/AI failure, export fallback)

## Tech Stack

- React + Vite (JavaScript)
- Tailwind CSS
- Recharts
- Axios
- React Router DOM
- Supabase JS
- Vitest (tests)

## Project Setup (Frontend)

### 1. Install dependencies
```bash
npm install
```

### 2. Configure environment variables
Create `.env` in the frontend root (or copy from `.env.example`):

```bash
VITE_API_URL=https://marketing-intelligence-backend.onrender.com

# Supabase (required for persistence)
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_ANON_KEY=your-anon-key
```

See `.env.example` for the template.

### 3. Run frontend (dev)
```bash
npm run dev
```

App runs on the Vite local URL (usually `http://localhost:5173`).

### 4. Build frontend
```bash
npm run build
```

### 5. Preview production build
```bash
npm run preview
```

## How to Run Backend (API)

This frontend expects the backend API (FastAPI) to be running.

### Backend repo
- Local path (example): `D:\Desktop\marketingintelligencebackend`
- GitHub: `https://github.com/ParulYadav03/marketing-intelligence-backend`

### Run backend locally
```bash
cd D:\Desktop\marketingintelligencebackend\backend
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

Copy the backend `.env.example` to `.env` and set `GEMINI_API_KEY` before starting the API.
Recommendation generation requires this key and returns a friendly error if the AI service
is unavailable; it does not substitute static recommendations.

Backend health check:
- `http://localhost:8000/health`

If running backend locally, set frontend `.env`:
```bash
VITE_API_URL=http://localhost:8000
```

## How to Run Tests

### Frontend tests (Vitest)
```bash
npm test
```

Current frontend tests cover:
- CSV export mapping/header (`Status` column)
- Marketing CSV validation (missing columns)
- Recommendation status mapping (Applied/Dismissed/Pending)

### Backend tests (Pytest)
From the backend repo:
```bash
cd D:\Desktop\marketingintelligencebackend\backend
python -m pytest -q
```

## Sample CSV (How to Use)

You can use the built-in sample from the app:
1. Open the app
2. On the Upload step, click **Download Sample CSV**
3. Upload the downloaded CSV
4. Click **Analyze with AI**

### Expected marketing CSV columns
```csv
date,campaign,channel,spend,revenue,clicks,conversions,impressions
```

Example row:
```csv
2026-04-01,Spring Sale,Meta Ads,1200,5400,3400,120,42000
```

If required columns are missing, the app shows a friendly validation message and disables Analyze until a valid file is uploaded.

## Supabase (Persistence)

This app uses Supabase for persistence (uploaded files, analyses, recommendation apply state).

- SQL schema: `supabase/schema.sql`
- Run the SQL in Supabase SQL Editor before testing persistence.

## Notes

- Frontend routes: `/`, `/upload`, `/dashboard`, `/results`, `/insights`, `/recommendations`
- Vercel SPA rewrite is configured in `vercel.json` to prevent refresh 404s.
