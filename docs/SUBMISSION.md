# SmogWise AI submission pack

**Challenge 6 — Urban Air Quality Assistant**

**Local technical readiness — READY**

**Production readiness for the optimization candidate — NOT READY**

**Competition submission readiness — NOT READY**

## Problem and solution

Households facing urban smog need practical decisions about exercise, commuting and indoor air. SmogWise AI converts a city forecast and household routine into a shareable morning, afternoon and evening plan. Each action explains what to do, when, why and how it may affect exposure or emissions.

The app shows regional modeled US AQI, PM2.5 and PM10, an hourly chart and a city-local table. Household composition, travel, activity, equipment and budget shape advice about outdoor exposure, cooking smoke, ventilation, filtration and lower-emission travel. Transport alternatives depend on actual service or ride availability and budget. Sharing requires a current plan.

## Architecture and development workflow

Next.js, TypeScript and Zod handle the interface and server routes. Open-Meteo provides geocoding and CAMS modeled air quality. The rules engine applies AirNow precautions. Groq uses strict structured outputs to choose eligible commute alternatives, prioritize optional actions and assemble an approved summary. A keyless or invalid-provider response yields a complete deterministic plan.

Codex supported MVP implementation, hardening and release verification. The Antigravity branch records a separate optimization pass, and Codex completed the follow-up verification and fixes. Groq handles runtime personalization. Eligibility and required narrative format await confirmation in the Challenge 6 portal. [Build workflow draft](BUILD_IN_PUBLIC.md) · [Architecture](ARCHITECTURE.md) · [Optimization audit](ANTIGRAVITY_EVALUATION.md) · [Organizer guidance](https://promptwars.in/promptwarsVirtual.html)

## Links

| Material | Link or status |
| --- | --- |
| Repository | [Public GitHub repository](https://github.com/shrguhaneogi-pixel/smogwise-ai) |
| Live app | [SmogWise AI on Vercel](https://smogwise-ai.vercel.app/) |
| Verified GitHub `main` revision | `ce6ae64` |
| Verified production revision | `ce6ae64` through the authenticated Vercel alias and deployment records |
| CI | [Passing main run 46273301035](https://github.com/shrguhaneogi-pixel/smogwise-ai/actions/runs/46273301035). Candidate PR CI pending. |
| Production demo | **PENDING public URL.** The existing 75-second recording shows the earlier `d42a686` release. [Transcript](PRODUCTION_DEMO.md) |
| Narrative | **PENDING publication URL or URLs.** [Draft](BUILD_IN_PUBLIC.md) |

## Verified quality and final checklist

The local optimization candidate passed the production build, ESLint, strict TypeScript, 65 unit and integration tests and six Playwright tests including axe. npm reported zero vulnerabilities and tracked size remains below 10 MB. The earlier release results and the current candidate evidence are recorded separately. [Candidate evaluation](ANTIGRAVITY_EVALUATION.md) · [Earlier release evaluation](EVALUATION.md)

- [x] Public repository, current main CI and Vercel production alias verified.
- [x] Local candidate generated a live Groq plan. The isolated keyless plan matched the rules.
- [x] Candidate browser regressions and targeted axe checks passed locally.
- [ ] Publish the prepared PR, confirm CI and verify the approved deployment's exact revision on the public domain.
- [ ] Repeat the signed-out production workflow for the candidate and verify the demonstration playback and public URL.
- [ ] Confirm Challenge 6 AI tool eligibility, required narrative format and video requirements with the organizer's portal.
- [ ] Publish the approved demo and narrative, then add and verify their public URLs.
- [ ] Authorize and complete the competition submission.
