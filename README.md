# SmogWise AI

**Breathe smarter. Live cleaner. Reduce your footprint.**

SmogWise AI turns a regional air quality forecast and a household’s routine into a morning, afternoon and evening action plan. Each action gives a time, a concrete step, the reasoning and the expected effect on exposure or emissions.

## Run locally

Requires Node.js 22.12 or newer and npm.

```bash
npm ci
npm run dev
```

Open [localhost:3000](http://localhost:3000). Choose a city, fill in the lifestyle profile and select **Generate my plan**. The city picker also offers an illustrative Kolkata forecast that works without upstream services.

### Enable AI personalization

Create `.env.local` using [.env.example](.env.example) and set `GROQ_API_KEY`. Restart the server, select a city in live mode and generate a plan. A successful Groq response produces the **AI-personalized** label. A missing key, timeout, malformed response or provider error produces **Rule-based plan**. The sample avoids provider calls. [Groq quickstart](https://console.groq.com/docs/quickstart).

## How it works

- Open-Meteo geocodes city names and serves CAMS modeled estimates for US AQI, PM2.5 and PM10. Hourly values use the city’s time zone. A relative dip can still have elevated pollution. [Open-Meteo air quality](https://open-meteo.com/en/docs/air-quality-api) · [CAMS](https://atmosphere.copernicus.eu/).
- Deterministic rules choose the actions, timing, factual explanations and qualitative impacts. Groq chooses among approved wording variants and intro styles using a strict JSON schema. [AirNow AQI guidance](https://www.airnow.gov/aqi/aqi-basics/) · [EPA indoor air guidance](https://www.epa.gov/indoor-air-quality-iaq/improving-indoor-air-quality) · [Groq structured outputs](https://console.groq.com/docs/structured-outputs).
- The browser stores the preferred city and lifestyle profile locally. The plan can be copied or shared as text.

Read the [architecture](docs/ARCHITECTURE.md), [security notes](docs/SECURITY.md) and [requirements](docs/REQUIREMENTS.md) for details.

## Demo

[Watch the sample workflow](docs/demo.webm) or [read the descriptive transcript](docs/DEMO.md). The recording is silent and uses illustrative Kolkata data.

## Verification

```bash
npm run lint
npm run typecheck
npm test
npm run build
npx playwright install chromium
npm run test:e2e
```

The Vitest suite uses mocked Open-Meteo and Groq responses. Playwright covers plan generation, sharing, persistence, keyboard use and mobile layout. It runs axe checks on the planner and city dialog. GitHub Actions runs both suites with the production build.

## Deploy on Vercel

Import this repository as a Next.js project. Set `GROQ_API_KEY` for each environment that should use AI, then deploy. Confirm that a city search returns results, the selected city displays **Modeled estimate**, and a generated plan is labeled **AI-personalized**. Check the fallback separately by disabling the key in a preview environment. [Vercel environment variables](https://vercel.com/docs/deployments/environments).
