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

Create `.env.local` using [.env.example](.env.example) and set `GROQ_API_KEY`. Restart the server, select a city in live mode and generate a plan. A validated Groq response produces the **AI-personalized** label. A missing key, timeout, invalid selection or provider error produces **Rule-based plan**. The illustrative sample makes no provider calls. The default model is `openai/gpt-oss-20b`. Set an override only if it supports strict structured outputs. [Groq quickstart](https://console.groq.com/docs/quickstart) · [Supported structured-output models](https://console.groq.com/docs/structured-outputs).

## How it works

- Open-Meteo geocodes city names and serves CAMS modeled estimates for US AQI, PM2.5 and PM10. Hourly values use the city’s time zone. A relative dip can still have elevated pollution. [Open-Meteo air quality](https://open-meteo.com/en/docs/air-quality-api) · [CAMS](https://atmosphere.copernicus.eu/).
- Rules set AQI precautions, timing, facts, impacts and sources. Groq can choose an eligible commute option, prioritize optional actions and compose a short summary from approved facts and trade-offs. Mandatory precautions stay first. Transport choices depend on the user's actual route, ride availability and budget. [AirNow particle pollution guide](https://www.airnow.gov/sites/default/files/2023-03/air-quality-guide-for-particle-pollution_0.pdf) · [EPA indoor air guidance](https://www.epa.gov/indoor-air-quality-iaq/improving-indoor-air-quality).
- The browser stores the preferred city and lifestyle profile locally. Copy and share become available after generation. A city or profile change, a new local day or a material forecast change requires regeneration.

Read the [architecture](docs/ARCHITECTURE.md), [security notes](docs/SECURITY.md), [requirements](docs/REQUIREMENTS.md) and [hardening evaluation](docs/EVALUATION.md) for details.

## Demo

[Watch the sample workflow](docs/demo.webm) or [read the descriptive transcript](docs/DEMO.md). This silent recording shows the original MVP with illustrative Kolkata data. The [build-in-public draft](docs/BUILD_IN_PUBLIC.md) describes the subsequent hardening work.

## Verification

```bash
npm run lint
npm run typecheck
npm test
npm run build
npx playwright install chromium
npm run test:e2e
```

Vitest uses mocked Open-Meteo and Groq responses, including different AI decisions, safety precedence and fallback. Playwright covers plan generation, sharing, invalidation, keyboard use and a 320 px layout. It runs axe checks on the planner and city dialog. GitHub Actions is configured to run both suites with the production build. See the [evaluation](docs/EVALUATION.md) for actual results and limitations.

## Deploy on Vercel

After the hardening changes land on `main`, import the repository through the Vercel dashboard as a Next.js project, with `main` as the production branch. Set the server-side `GROQ_API_KEY` for each environment that should use AI. In a signed-out browser, verify city search, modeled forecasts, the **AI-personalized** badge and copy or share. Verify the fallback in a preview environment with the key absent. [Vercel GitHub imports](https://vercel.com/docs/git/vercel-for-github) · [Vercel environments](https://vercel.com/docs/deployments/environments).
