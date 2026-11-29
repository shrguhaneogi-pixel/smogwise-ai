# SmogWise AI hardening evaluation

**Release readiness — NOT READY**

The baseline was `main` at `2ac627e`, which already included the MVP through PR #1. This assessment covers the locally verified code on `codex/smogwise-hardening`. The six dimensions and priorities below are from the supplied Challenge 6 brief. Scoring and challenge-specific eligibility remain subject to the organizer's portal. [Baseline GitHub Actions run](https://github.com/shrguhaneogi-pixel/smogwise-ai/actions/runs/46236715274).

## Judging criteria

| Criterion | Priority | Evidence |
| --- | --- | --- |
| Code Quality | High | Strict TypeScript, lint and production build passed. The rules generate a complete plan. A separate module defines eligible AI choices and assembles validated decisions. [Rules](../src/lib/recommendation-engine.ts) · [Decision layer](../src/lib/plan-personalization.ts) |
| Problem Statement Alignment | High | The plan links modeled air quality to household-sensitive precautions, what to do, a reason and a qualitative effect. Two distinct valid mocked Groq responses chose different commute actions and kept the same required precaution. The live Groq check remains pending. [Traceability](#challenge-6-traceability) · [Route tests](../tests/integration/routes.test.ts) |
| Security | Medium | Source review and tests verified bounded inputs and provider responses, validated choices, fixed destinations, deadlines, fallback, throttling and production headers. Hosting and broader security limitations are listed below. [Security notes](SECURITY.md) |
| Efficiency | Medium | Forecast processing took less time on the fixed local fixture. Request counts stayed the same. The initial JavaScript increased by 1,103 gzipped bytes. [Measurements](#before-and-after) |
| Testing | Low | 51 unit and integration tests and five browser tests passed locally. Coverage includes AQI boundaries, provider failures, invalid AI decisions, stale data, expired plans and disabled sharing. [Unit tests](../tests/unit) · [Browser tests](../tests/e2e/planner.spec.ts) |
| Accessibility | Low | Browser tests covered keyboard navigation, dialog focus, status and error announcements, reduced motion, textual forecast values, and overflow at 320 px. Axe checks passed on the main planner, city dialog and AI result. These checks cover the tested flows. [Browser tests](../tests/e2e/planner.spec.ts) |

## Challenge 6 traceability

| Requirement | Implementation evidence |
| --- | --- |
| Location-aware urban air quality | City search and CAMS modeled US AQI, PM2.5 and PM10 in city-local time. [Forecast adapter](../src/lib/air-quality.ts) |
| Household and lifestyle personalization | Household size, children and older-adult flags, activity and commute schedules, equipment and budget drive daypart choices. [Profile form](../src/components/profile/profile-form.tsx) · [Rules](../src/lib/recommendation-engine.ts) |
| Severe winter-smog response | Source-based precautions at 101, 151, 201 and 301 preserve stronger advice where appropriate. A relative dip still requires a local check. [Rule tests](../tests/unit/recommendation.test.ts) · [AirNow guide](https://www.airnow.gov/sites/default/files/2023-03/air-quality-guide-for-particle-pollution_0.pdf) |
| Indoor improvements | Kitchen exhaust, reduced cooking smoke and incense, filtration, and ventilation guidance that accounts for heat. [Approved guidance](../src/data/guidance.json) |
| Low-emission alternatives | Conditional transit and existing carpools, a usual-commute fallback, and grouping necessary trips. [Approved decisions](../src/lib/plan-personalization.ts) |
| Explain direct impact | Each action carries timing, reasoning, an exposure or emissions impact and a source. Effects are qualitative. [Action cards](../src/components/action-plan/plan-card.tsx) |
| Families and communities | The current plan can be shared natively or copied as plain text. The planner disables sharing after a city or profile change, expiry or a material refresh. [Plan validity](../src/lib/plan-validity.ts) · [Sharing](../src/components/action-plan/plan-card.tsx) |
| Meaningful generative AI | A single strict Groq response can change an eligible commute choice or optional order and select facts for the daily summary. Rules supply measurements, timing, conditions and required precautions. [Groq service](../src/lib/ai-service.ts) · [Decision tests](../tests/integration/routes.test.ts) |

## Confirmed defects and fixes

| Priority | Baseline finding | Resolution |
| --- | --- | --- |
| P0 | AI selected wording and a preset introduction. | Validated decisions change the plan itself. Conditional alternatives preserve the deterministic commute default. |
| P0 | Very unhealthy and hazardous AQI reused lower-category guidance. | AirNow precautions now distinguish the severity bands and sensitivity groups. The plan accounts for heat, ventilation and cooking smoke. |
| P1 | A changed profile or material refresh could leave an old result shareable. Prior-day plans could remain visible as today’s. | Invalidate on edits, relevant forecast changes and city-local midnight. Reset on city changes. Close an open share dialog on invalidation and require regeneration. |
| P1 | An empty current snapshot could hide hourly data, and elapsed times could influence recommendations. | Use the hourly snapshot for an empty current response. Match the scheduled minute and use complete upcoming hours for relative windows. |
| P1 | Upstream responses were decoded before a byte limit. | Bound upstream JSON to 128 KiB before parsing and retain typed failure and fallback paths. |
| P1 | Loading status could be deferred inside a busy region, and refresh appeared usable during generation. | Move announcements outside busy content, disable refresh during generation and retain the personalized note alongside the forecast notice. |

Implementation commits are `58878e1` for AI decisions, `2dcf18a` for safety and plan validity, and `509949d` for response limits, privacy and readability.

## Before and after

| Measure | Baseline | Hardened |
| --- | ---: | ---: |
| Unit and integration tests passed | 32 | 51 |
| Browser tests passed | 3 | 5 |
| npm vulnerabilities reported | 0 | 0 |
| Tracked files in bytes | 1,783,202 | 1,827,453 |
| Initial JavaScript in bytes, raw | 757,005 | 760,171 |
| Initial JavaScript in bytes, gzip | 231,690 | 232,793 |
| Median forecast normalization | 18.120 ms | 0.665 ms |
| Median lower-window selection | 10.431 ms | 0.277 ms |
| Forecast provider requests, cold / warm | 1 / 0 | 1 / 0 |
| Warm AI generation, forecast / Groq requests | 0 / 1 | 0 / 1 |
| Warm generation without a key, forecast / Groq requests | 0 / 0 | 0 / 0 |
| Illustrative generation, forecast / Groq requests | 0 / 0 | 0 / 0 |

Tests ran on Windows with Node 24.19.0, Next.js 16.4.6 and Chrome for Playwright. ESLint, strict TypeScript and the optimized production build also passed. Live Kolkata smoke testing returned a geocoded match, 24 hourly readings with current US AQI, PM2.5 and PM10, and a rule-based plan spanning all three dayparts without a Groq key.

Both JavaScript measurements sum the seven unique initial script URLs from the production HTML. Gzip totals use Node zlib defaults per file. Both timing measurements use the same 48-hour Asia/Kolkata fixture at 09:15, with 20 warmups and 50 calls per function. Normalization operates on the 48 provider rows. Window selection operates on the 24 normalized rows for the current local day. These are local function timings. Request counts use the same fixed clock and mocked providers in one process. Different hosting instances may have separate caches. Tracked size sums Git blob sizes for the revision tree.

## Security and verification limits

The source and tests cover Zod validation, allowlisted AI IDs, the streamed 4 KiB inbound and 128 KiB upstream limits, cross-site browser POST handling, fixed HTTPS destinations, redirect rejection, upstream deadlines, and failure behavior. The app sends coarse household categories to Groq and keeps exact location and scheduled times out of the prompt. Common secret-pattern checks on reachable Git history and the tracked working tree found zero matches. The only tracked environment file is the blank-key example. Pattern checks and npm advisories are limited to the formats and registry data checked.

The production CSP allows inline scripts and styles for the current Next.js implementation and omits development `unsafe-eval`. Rate limiting and cache entries are instance-local. Production traffic, deployment headers and provider quotas still require hosting verification. Forecasts are regional models, and browser/axe checks cover the routes and states exercised. [Details](SECURITY.md).

## Release handoff

| Gate | Status |
| --- | --- |
| Local checks, public baseline repository and baseline CI | Verified |
| Existing public sample video | Verified. The 25.25-second MVP recording played anonymously in a fresh Chrome session. [Video](https://github.com/shrguhaneogi-pixel/smogwise-ai/blob/main/docs/demo.webm) · [Transcript](DEMO.md) |
| Live Groq on the hardened revision | PENDING owner credential and live check |
| Hardened revision on GitHub and deployed to Vercel | PENDING owner authorization, remote CI and production verification |
| Challenge eligibility and required narrative format | PENDING owner verification |
| Narrative publication and final submission | PENDING owner authorization |

The organizer's building instructions allow other AI tools in one place, while its FAQ requires Antigravity. The public submission guidance also describes both a LinkedIn narrative and a technical article plus a LinkedIn post. The owner must confirm which rules apply to Challenge 6 and check whether the existing illustrative video meets the portal's requirements. [PromptWars Virtual organizer guidance](https://promptwars.in/promptwarsVirtual.html?isExternalLinkRedirection=true).

1. Set `GROQ_API_KEY` in the ignored `.env.local`, restart the app, and generate a live plan until the result shows **AI-personalized**. Review the selected routine and profile-specific explanation. Confirm the keyless path separately.
2. Confirm tool eligibility, narrative format and media requirements in the Challenge 6 portal. Review the [draft narrative](BUILD_IN_PUBLIC.md) against those requirements.
3. Authorize push and creation of the hardening PR to `main`. Review repository CI and authorize merge when verified.
4. Authorize deployment. Import the repository in the Vercel dashboard, choose Next.js and `main`, and set the Groq key in the target environment. In a signed-out browser, verify the production city search, real forecasts, AI decision and sharing. Verify the keyless fallback in preview and check the demo link. [Vercel GitHub imports](https://vercel.com/docs/git/vercel-for-github).
5. Review and authorize narrative publication and competition submission after the eligibility and production gates are satisfied.
