# BreatheWise AI — Urban Air Quality & Sustainable Living Assistant

**BreatheWise AI** is a full-stack GenAI web application that helps families and communities navigate severe winter smog and urban air pollution. Built for **Google PromptWars Challenge 6**, it pairs live location-aware atmospheric chemistry and weather forecasts with server-side **Google Gemini** reasoning to deliver personalized daily routines, indoor air safety plans, low-emission mobility choices, multilingual weather/safety chat, and transparent environmental impact tracking.

---

## Google PromptWars Challenge 6 Problem Statement

**Challenge 6: Urban Air Quality Assistant**

> Create a GenAI-powered assistant that helps families and communities navigate severe winter smog and urban air pollution. The application must suggest low-emission daily routines, indoor air quality hacks, and sustainable alternatives tailored to the user's location and lifestyle, while clearly explaining the direct impact of their choices.

BreatheWise AI addresses every part of this challenge with:
- Grounded, non-fabricated atmospheric readings using **US EPA AQI** (with automatic EPA breakpoint fallback from PM2.5/PM10 when upstream `us_aqi` is absent) clearly separated from modelled forecasts and **Demo Winter Smog Data**.
- Profile-driven **Gemini AI** reasoning tailored to household composition (children, adults, elderly, respiratory sensitivity), commute mode, home type, purifier availability, and budget.
- Honest **Direct Impact** explanations showing **Action**, **Why**, **Household Benefit**, **Environmental Benefit**, and **Limitations/Uncertainty** without unsupported medical claims.

---

Live Demo : https://breathewise-ai-2.ai.studio

## Key Features

### 1. Overview Dashboard
- **Interactive Location Switcher (`LocationSelector`)**: City search via Open-Meteo Geocoding, browser GPS geolocation with reverse geocoding, and graceful IP-based fallback.
- **Live Air Quality & Weather Telemetry**: US EPA AQI gauge, PM2.5, PM10, NO₂, O₃, temperature, humidity, wind speed, data source/timestamp attribution, and clear `Observed` vs `Modelled Forecast` vs `DEMO DATA` badges.
- **24-Hour AQI Trend & 5-Day Weather Forecast**: Smooth Motion-animated hourly AQI chart (`Recharts`) plus 5-day Open-Meteo temperature, rain probability, wind, UV, and AQI outlook.
- **AI Top 3 Daily Recommendations**: Grounded in live location metrics and household profile.

### 2. Live Air Quality & Pollution Map
- Detailed pollutant breakdown (PM2.5, PM10, NO₂, O₃, SO₂, CO, Dust, UV Index) alongside WHO/US EPA context.
- Interactive **Leaflet + OpenStreetMap** visualization centered on the active city with a **Delhi Severe Winter Smog Demo** toggle for demonstrating extreme pollution scenarios.

### 3. My Daily Planner (Personalized GenAI Routines)
- Captures user profile: age group, occupation, commute type (`two_wheeler`, `car`, `public_transit`, `walk_cycle`, `remote`), exercise routine, household count (children, adults, elderly), respiratory sensitivity, home type, purifier availability, and budget tier.
- Uses **Gemini** (`gemini-4-hydrogen` with automatic `gemini-3.1-flash-lite` fallback) to produce tailored **Morning, Afternoon, and Evening** routines with precaution levels, environmental reasoning, household benefits, low-emission swaps, and limitations.

### 4. Indoor Air Safety
- Outdoor-to-indoor ventilation verdicts (`Open Windows`, `Brief Cross-Ventilation`, `Keep Sealed & Filter`) derived from live AQI and hourly dispersion windows.
- Interactive **Room-Size HEPA CADR Calculator**, cooking/dust/smoke mitigation tips, budget DIY MERV-13 box-fan alternatives, persistent household checklist, and explicit science notes on why houseplants cannot replace mechanical filtration.

### 5. Green Mobility
- Compares Solo Car, Two-Wheeler, Carpool, Public Transit, Cycling, and Walking across custom trip distances and purposes.
- Documents transparent tailpipe CO₂ assumptions (fleet averages, not telemetry), displays Recharts emissions comparisons, suppresses outdoor cycling/walking suggestions during unhealthy AQI, and generates Gemini route advice.

### 6. BreatheWise AI Chat
- Context-aware conversational assistant synced with live weather, rain probability, multi-day outlook, AQI, and household profile.
- **Weather Prediction & All-Age Safety Report** quick generator covering Children & Teens, Adults & Commuters, and Seniors (60+).
- Multilingual responses in **English**, **Telugu (తెలుగు)**, **Hindi (हिन्दी)**, and **Malayalam (മലയാളം)**.
- Built-in controls to **Remove Previous History**, **Clear All**, delete individual messages, or **Retry** after transient rate limits.

### 7. Impact Tracker & Badges
- Logs daily low-emission actions (car-free commutes, indoor filter days, public transit, carpooling, trip consolidation, eco energy choices).
- Clearly separates **Measured Logged Actions** from **Estimated CO₂e Savings**.
- Weekly bar chart (`Recharts`), eco points, community challenges, and unlockable **Achievement Badges** (e.g., *Carbon Neutral Week*, *Green Commuter*, *Clean Air Guardian*).

### 8. Smart Alerts & Settings
- Configurable US AQI and PM2.5 alert thresholds, timestamped in-app warning banners, optional browser notification permission, and **Delhi Smog Demo Mode** toggle.

---

## Technology Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend** | React 19, TypeScript, Vite 8, Tailwind CSS v4 (`@tailwindcss/vite`), Motion (`motion/react`), Recharts, Lucide React, Leaflet |
| **Backend** | Node.js (v22+), Express 4, TypeScript (`tsx` in dev, native type-stripping in production), `dotenv` |
| **AI SDK** | `@google/genai` (server-side only; `gemini-4-hydrogen` primary + `gemini-3.1-flash-lite` fallback) |
| **External APIs** | Open-Meteo Air Quality, Weather Forecast & Geocoding APIs; OpenStreetMap Nominatim; `ipwho.is` |

---

## Application Architecture

```text
├── index.html                  # App shell, metadata, fonts, Leaflet CSS
├── metadata.json               # Applet metadata & permissions
├── server.ts                   # Express API server + Vite middleware (dev) / dist static server (prod)
├── server/
│   ├── routes/
│   │   └── api.ts              # REST endpoints (/api/health, /api/environment, /api/geocode, /api/ai/*)
│   └── services/
│       ├── airQualityService.ts # Open-Meteo AQ + Weather aggregation, geocoding, caching, EPA fallback
│       └── geminiService.ts     # Server-side @google/genai orchestration, schema validation, 429/503 fallback
├── src/
│   ├── main.tsx                # React root mount
│   ├── App.tsx                 # Global navigation, location/profile/alerts/impact/chat state & persistence
│   ├── index.css               # Tailwind CSS v4 theme & glass-surface styling
│   ├── assets/images/          # Bundled visual assets
│   ├── components/             # Modular feature views & widgets
│   │   ├── AqiGauge.tsx
│   │   ├── BreatheWiseChatView.tsx
│   │   ├── DailyPlannerView.tsx
│   │   ├── GreenMobilityView.tsx
│   │   ├── ImpactTrackerView.tsx
│   │   ├── IndoorSafetyView.tsx
│   │   ├── LiveAirQualityView.tsx
│   │   ├── LocationSelector.tsx
│   │   ├── OverviewDashboard.tsx
│   │   ├── PollutionMap.tsx
│   │   └── SettingsAlertsView.tsx
│   ├── services/
│   │   └── apiClient.ts        # Typed frontend client for /api/* with timeouts & payload validation
│   ├── types/
│   │   └── breathewise.ts      # Shared TypeScript contracts across client & server
│   └── utils/
│       ├── aqi.ts              # Official US EPA PM2.5/PM10 AQI calculation, categories & alert checks
│       ├── demoData.ts         # Clearly labelled Delhi Winter Smog demo snapshot generator
│       ├── mobility.ts         # Emission factors & trip mode comparisons
│       └── storage.ts          # localStorage persistence helpers
├── .env.example                # Safe environment variable template
├── .gitignore
├── package.json
├── tsconfig.json
└── vite.config.ts
```

### Request & Data Flow
1. The React frontend requests location & atmospheric data from `/api/environment`, `/api/geocode`, `/api/reverse-geocode`, or `/api/ip-locate`.
2. `airQualityService.ts` fetches live Open-Meteo Air Quality (Copernicus CAMS) and Weather Forecast feeds in parallel, falls back to official US EPA PM2.5/PM10 breakpoints if `us_aqi` is null, and caches complete snapshots briefly in memory.
3. AI features call `/api/ai/overview-tips`, `/api/ai/daily-planner`, `/api/ai/indoor-guidance`, `/api/ai/mobility-advice`, and `/api/ai/chat`, passing the current environmental snapshot and household profile.
4. `geminiService.ts` calls Google Gemini strictly on the server so `GEMINI_API_KEY` is never exposed to client bundles.

---

## API Integrations

### Internal Backend Endpoints (`server/routes/api.ts`)
- `GET /api/health` — Returns `{ status, aiConfigured, timestamp }`.
- `GET /api/geocode?q=<city>` — Searches global cities via Open-Meteo Geocoding.
- `GET /api/reverse-geocode?lat=<lat>&lon=<lon>` — Resolves coordinates via OpenStreetMap Nominatim.
- `GET /api/ip-locate` — Approximate IP location lookup via `ipwho.is`.
- `GET /api/environment?lat=<lat>&lon=<lon>&name=<city>` — Combined Air Quality + 5-day/hourly Weather snapshot.
- `POST /api/ai/overview-tips` — Generates top 3 daily recommendations with household/environmental impact.
- `POST /api/ai/daily-planner` — Generates Morning, Afternoon, and Evening routines.
- `POST /api/ai/indoor-guidance` — Generates room-sized HEPA/ventilation/budget guidance.
- `POST /api/ai/mobility-advice` — Generates distance & AQI-aware transport recommendations.
- `POST /api/ai/chat` — Multi-turn multilingual chat with weather & all-age safety grounding.

### External Data Sources
- **Google Gemini API (`@google/genai`)**: Natural-language reasoning and structured JSON output.
- **Open-Meteo Air Quality API**: US AQI, PM2.5, PM10, NO₂, O₃, SO₂, CO, Dust, UV Index.
- **Open-Meteo Weather & Geocoding APIs**: Temperature, apparent temperature, humidity, wind speed, precipitation probability, WMO weather codes, and multi-day forecasts.
- **OpenStreetMap & Nominatim**: Interactive Leaflet map tiles and reverse geocoding.

---

## Local Installation

### Prerequisites
- **Node.js `>= 22.6`** (required for `npm start` native TypeScript execution on `server.ts`; `npm run dev` uses `tsx`)
- **npm `>= 10`**
- A **Google Gemini API key** from [Google AI Studio](https://aistudio.google.com/)

### Setup Steps
```bash
# 1. Clone the repository
git clone <your-github-repo-url>
cd breathewise-ai

# 2. Install dependencies
npm install

# 3. Create your local environment file (never commit .env)
cp .env.example .env
```

Edit `.env` and add your Gemini API key (see **Environment Variable Setup** below), then start the app:

```bash
# Start development server (Express API + Vite HMR/middleware on port 3000)
npm run dev
```

Open `http://localhost:3000` in your browser.

### Additional Scripts
```bash
npm run lint     # Run TypeScript type-checking (tsc --noEmit)
npm run build    # Build production frontend bundle into dist/
npm start        # Run production Express server (requires npm run build first)
npm run clean    # Remove dist/ and build artifacts
```

---

## Environment Variable Setup

Create a `.env` file in the project root based on `.env.example`:

| Variable | Required | Default | Description |
| :--- | :--- | :--- | :--- |
| `GEMINI_API_KEY` | Yes (for AI features) | — | Server-side Google Gemini API key. Never expose with a `VITE_` prefix. |
| `PORT` | No | `3000` | Port on which the Express server listens. |
| `APP_URL` | No | `http://localhost:3000` | Public base URL of your deployed instance. |

> **Security Note:** `.gitignore` ignores all `.env` and `.env.*` files (except `.env.example`). Never commit real API keys or credentials to version control.

---

## Deployment Instructions

BreatheWise AI ships as a single unified Node.js + Express service that serves both `/api/*` and the built Vite static bundle (`dist/`).

### Standard Node.js / Cloud Hosting (Cloud Run, Render, Railway, Fly.io, VPS)
1. Configure environment variables on your host:
   - `NODE_ENV=production`
   - `GEMINI_API_KEY=<your-gemini-api-key>`
   - `PORT=3000` (or platform-assigned `PORT`)
2. Set the **Build Command**:
   ```bash
   npm install && npm run build
   ```
3. Set the **Start Command**:
   ```bash
   npm start
   ```
   (`npm start` runs `node server.ts`, which detects `NODE_ENV=production`, serves static files from `dist/`, and mounts `/api/*`.)
4. Verify health after deploy:
   ```bash
   curl https://<your-domain>/api/health
   # Expected: {"status":"ok","aiConfigured":true,"timestamp":"..."}
   ```

---

## Disclaimer
Air quality metrics from Open-Meteo are model-based gridded atmospheric estimates (Copernicus CAMS) and may differ from street-level regulatory monitors. BreatheWise AI provides environmental precaution guidance and does not provide medical diagnoses or clinical advice.
