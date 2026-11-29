# SmogWise AI submission pack

**Challenge 6 — Urban Air Quality Assistant**

**Technical readiness — READY**

**Competition submission readiness — NOT READY**

## Problem and solution

Households facing urban smog need practical decisions about exercise, commuting and indoor air. SmogWise AI converts a city forecast and household routine into a shareable morning, afternoon and evening plan. Each action explains what to do, when, why and how it may affect exposure or emissions.

The app shows regional modeled US AQI, PM2.5 and PM10, an hourly chart and a city-local table. Household composition, travel, activity, equipment and budget shape advice about outdoor exposure, cooking smoke, ventilation, filtration and lower-emission travel. Transport alternatives depend on actual service or ride availability and budget. Sharing requires a current plan.

## Architecture and development workflow

Next.js, TypeScript and Zod handle the interface and server routes. Open-Meteo provides geocoding and CAMS modeled air quality. The rules engine applies AirNow precautions. Groq uses strict structured outputs to choose eligible commute alternatives, prioritize optional actions and assemble an approved summary. A keyless or invalid-provider response yields a complete deterministic plan.

Codex supported the MVP implementation, tests, hardening and release verification. Groq is the runtime personalization provider. Eligibility and required narrative format are pending confirmation in the Challenge 6 portal. [Actual build workflow draft](BUILD_IN_PUBLIC.md) · [Architecture](ARCHITECTURE.md) · [Organizer guidance](https://promptwars.in/promptwarsVirtual.html?isExternalLinkRedirection=true).

## Links

| Material | Link or status |
| --- | --- |
| Repository | [Public GitHub repository](https://github.com/shrguhaneogi-pixel/smogwise-ai) |
| Live app | [SmogWise AI on Vercel](https://smogwise-ai.vercel.app/) |
| Verified GitHub revision | `d42a686` on `main` |
| Verified production revision | `d42a686` through the authenticated Vercel alias and deployment records |
| CI | [Passing run 46242136088](https://github.com/shrguhaneogi-pixel/smogwise-ai/actions/runs/46242136088) |
| Production demo | **PENDING public URL.** Verified 75-second recording stored outside the repository. [Transcript](PRODUCTION_DEMO.md) |
| Narrative | **PENDING publication URL or URLs.** [Draft](BUILD_IN_PUBLIC.md) |

## Verified quality and final checklist

The release revision passed the production build, ESLint, strict TypeScript, 51 unit and integration tests, and five Playwright tests including axe. npm reported zero vulnerabilities. The release revision contains 1,827,453 tracked bytes. The [evaluation](EVALUATION.md) documents the six judging criteria, implementation traceability, historical comparisons and checks still pending.

- [x] Public repository, merged source revision, and passing main-branch CI verified.
- [x] Live local and production Groq verified. The isolated keyless plan matches the deterministic output.
- [x] Signed-out browser smoke test and accessibility regressions verified.
- [x] Production demonstration recorded, checked for playback, and transcribed.
- [x] Exact production domain and source revision verified in authenticated Vercel records.
- [ ] Confirm Challenge 6 AI tool eligibility, required narrative format and video requirements with the organizer's portal.
- [ ] Publish the approved demo and narrative, then add and verify their public URLs.
- [ ] Authorize and complete the competition submission.
