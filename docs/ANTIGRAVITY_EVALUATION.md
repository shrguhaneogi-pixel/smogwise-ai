# SmogWise AI — Antigravity Evaluation, Remediation & Verification Report

> Scores use the frozen internal engineering rubric. The competition's actual scores and scoring method remain unknown. Sections 1–5 preserve the earlier Antigravity branch report as a historical record. Section 6 records the independent Codex follow-up on 29 November 2026. [Earlier Codex hardening and release verification](EVALUATION.md)

## 1. Verified Baseline Revision

- **Starting `main` HEAD:** `971c0f5c676ef8d89d67ce9fbc1cac70626d2dfd` (`Merge pull request #3 from shrguhaneogi-pixel/codex/smogwise-release`)
- **Remote `origin` connectivity:** Verified (`git ls-remote origin` matched `971c0f5` on `HEAD` and `refs/heads/main`)
- **Evaluation branch:** `antigravity/competition-final-optimization` (branched from `971c0f5`)
- **Initial working tree:** Clean (`main...origin/main`, zero owner uncommitted changes)
- **Tracked repository size (`HEAD`):** `1,837,111` bytes (~1.75 MiB / 1.84 MB, well below the 10 MB cap)

## 2. Environment and Tools Used

- **OS & Runtime:** Windows (`win32 x64`), Node.js `v24.19.0`, npm `11.17.0`, Next.js `16.4.6`, Vitest `4.1.12`, Playwright `1.58.0` (`PLAYWRIGHT_CHANNEL=chrome`), Python `3.14.0`
- **Local configuration:** The earlier report recorded an ignored `.env.local` with a server-side Groq key configured.
- **Baseline verification results at `971c0f5`:**
  - `npm run lint`: PASS (`eslint .`, exit 0)
  - `npm run typecheck`: PASS (`tsc --noEmit`, exit 0)
  - `npm test`: PASS (`vitest run`: 4 test files, 51 tests passed in 2.60s)
  - `npm run build`: Initial run failed on stale `.next/turbopack` cache (`PostCssTransformedAsset` panic); after clearing stale `.next`, clean `npm run build` (Turbopack) PASSED cleanly (`compile 11.3s`, `tsc 10.6s`, `static 2.0s`, exit 0). Clean `npx next build --webpack` also PASSED.
  - `npm run test:e2e`: Default Chromium headless shell binary `chromium_headless_shell-1255` was absent (`Executable doesn't exist`); with `PLAYWRIGHT_CHANNEL=chrome`, all 5 Playwright tests (including axe checks) PASSED in 22.0s against the clean Turbopack build.
  - `npm audit`: PASS (0 vulnerabilities reported)
  - Secret pattern scan (working tree + reachable Git history): PASS (0 matches; only `.env.example` tracked)
- **Baseline performance & bundle measurements:**
  - Initial JS bundle (`index.html` script tags): 7 chunks, `760,171` raw bytes, `232,793` gzip bytes; CSS: 1 file, `25,229` raw bytes, `6,645` gzip bytes
  - Local function timings (`node v24.19.0`, 20 warmups, 50 samples):
    - `normalizeForecast(48h)`: median `0.4652 ms`, p95 `0.9700 ms`
    - `lowerWindow(24h)`: median `0.2508 ms`, p95 `0.6048 ms`
    - `selectActions(fresh)`: median `0.7073 ms`, p95 `0.9039 ms`
    - `personalizationOptions`: median `0.0719 ms`, p95 `0.1774 ms`
    - `applyPersonalization`: median `0.0059 ms`, p95 `0.0223 ms`
    - `forecastChanged`: median `0.7961 ms`, p95 `0.9907 ms`
- **Skills & orchestration capabilities loaded:** `run-workflow`, `superpowers`, `warpgrep`, `graphify` (268 AST nodes, 604 edges, 15 communities generated outside the tracked repo in conversation scratch), `code-reviewer`, `codex-security`, `vercel-react-best-practices`, `browser-use`, `web-design-guidelines`, `simplify`.

## 3. Frozen Proxy Scoring Rubric

Weights: Code Quality `30%`, Problem Statement Alignment `30%`, Security `15%`, Efficiency `15%`, Testing `5%`, Accessibility `5%`.
Anchor credits per subcriterion: `0%` (absent/broken), `25%` (major deficiencies), `50%` (partially functional), `75%` (substantially implemented with weaknesses), `100%` (fully satisfied with verification).

| Criterion | Subcriterion | Max Pts |
|---|---|---:|
| **Code Quality (30%)** | CQ-1 Architecture, Modularity & Client/Server Separation | 25 |
| | CQ-2 Implementation Simplicity & Maintainability | 25 |
| | CQ-3 Type Safety & Schema Contracts | 25 |
| | CQ-4 React & Next.js Quality | 25 |
| **Problem Statement Alignment (30%)** | PA-1 Meaningful & Safe GenAI Personalization | 25 |
| | PA-2 Severe Winter Smog & Location Accuracy | 20 |
| | PA-3 Low-Emission Routines & Practical Alternatives | 20 |
| | PA-4 Indoor Air Quality & Household Context | 20 |
| | PA-5 Direct Impact Explanations & Family/Community Sharing | 15 |
| **Security (15%)** | SEC-1 Secrets, Config & Client Boundary | 20 |
| | SEC-2 Input & Upstream Payload Validation | 25 |
| | SEC-3 Web, Header & AI Guardrails | 30 |
| | SEC-4 Availability & Abuse Resistance | 25 |
| **Efficiency (15%)** | EFF-1 Algorithmic & Data Processing Efficiency | 25 |
| | EFF-2 Frontend Bundle & Rendering Efficiency | 25 |
| | EFF-3 Backend Caching, Deduplication & Network Economy | 25 |
| | EFF-4 AI Token & Request Economy | 25 |
| **Testing (5%)** | TST-1 Unit & Domain Boundary Coverage | 30 |
| | TST-2 Integration & Failure-Path Coverage | 30 |
| | TST-3 End-to-End & Accessibility Automation | 25 |
| | TST-4 Test Quality & Determinism | 15 |
| **Accessibility (5%)** | ACC-1 Semantics, Structure & Labels | 25 |
| | ACC-2 Keyboard, Focus & Dialog Management | 25 |
| | ACC-3 Dynamic Status, Errors & Motion | 25 |
| | ACC-4 Visual Contrast, Non-Color Meaning & Mobile Reflow | 25 |

## 4. Initial Six-Criterion Evaluation (Baseline `971c0f5`)

Executed via six independent read-only specialist reviewers in `run_workflow` plus live interactive browser inspection on `http://127.0.0.1:3177`.

| Criterion | Weight | Score | Weighted Contribution | Confidence | Key Verified Deductions |
|---|---:|---:|---:|---:|---|
| Code Quality | 30% | 75.00 / 100 | 22.500 | High | Entire page rooted in `"use client"` `Planner`; `zod` + `guidance.json` bundled client-side; `queueMicrotask` hydration flash; duplicated AQI bounds/schemas; silent catches; `as` cast on catalog |
| Problem Statement Alignment | 30% | 53.75 / 100 | 16.125 | High | Elapsed morning times leave elevated afternoon/evening AQI unwarned; heat-centric wording missing winter-smog specifics (inversions, solid-fuel smoke, N95/KF94 respirators); `householdSize` & `budget: "low"` unused in rules; duplicate `cooking-low-smoke`; motorbike omitted from 151–200 precautions; narrow 6-enum AI decision space lacking coarse AQI/PM2.5 context |
| Security | 15% | 80.00 / 100 | 12.000 | High | Open-Meteo `geocodeSchema` rejects `null` fields before per-item filtering; `payloadSchema` rejects float `us_aqi` & `null` optional fields; unconditional `reasoning_effort: "low"` breaks non-reasoning `GROQ_MODEL` overrides; rate limiting precedes structural POST validation & lacks non-Vercel isolation/hard cap; FIFO forecast cache |
| Efficiency | 15% | 68.75 / 100 | 10.313 | High | ~110 KB raw (~32 KB gz) `zod` in initial client chunk; unoptimized `radix-ui` barrel + eager closed modals + unused `Slot`; uncached per-call `Intl.DateTimeFormat`; per-minute full-tree re-renders & unrounded SVG coordinates; `generating` resets 10-min interval |
| Testing | 5% | 50.00 / 100 | 2.500 | High | Order-dependent shared cache (`22.57`) & rate-limit clock leakage in `routes.test.ts`; untested `low`/`flexible` budgets, `walk`/`cycle`/`motorbike`/`transit` commutes, DST transitions, `/api/locations` errors, `415`/`429` route limits, Groq `finish_reason: "length"`, native `navigator.share`, Share/outage axe scans |
| Accessibility | 5% | 68.75 / 100 | 3.438 | High | `.checkbox-row legend` overlaps & blocks checkbox clicks at `<= 365px` (reproduced in Chrome); prohibited `aria-label` on `<strong>` on null-AQI outage (`aria-prohibited-attr`); 2:1 SVG text/marker distortion & `"AQI"`/`"240"` overlap at `320px`; silent Share dialog copy feedback; clipped `.city-results` focus ring; `< 24px` standalone links |
| **Initial Weighted Proxy Score** | **100%** | — | **66.88 / 100** | High | Internal engineering benchmark at `971c0f5` (not an official score) |

## 5. Confirmed Findings Register (Triage)

- **P1-01 (`ACC-F2`, High, Accessibility):** `.checkbox-row legend` uses `position: absolute` without width bounds, overlapping `"Children"` and `"Vented hood"` checkboxes by ~9–11px at `<= 365px` and intercepting clicks (`src/app/globals.css:119-121, 206`).
- **P1-02 (`ACC-F1`, High, Accessibility):** `<strong aria-label="AQI unavailable">` violates ARIA role rules during null-AQI outages (`src/components/dashboard/air-card.tsx:30`).
- **P1-03 (`F-PA-03`, High, Problem Alignment):** Elapsed routine times drop AQI context and leave active households unwarned during elevated live AQI (`101–200`) later in the day; `(id, period)` deduplication drops upcoming timed warnings when `currentAqi >= 201` (`src/lib/recommendation-engine.ts:47-80, 104`, `src/lib/forecast.ts:58-66`).
- **P1-04 (`F-PA-01/02/04/05/06/08`, High, Problem Alignment):** Missing winter-smog context (inversions, biomass/wood smoke, N95/KF94 fit while preserving heat/ventilation checks), unused `householdSize` & `budget: "low"`, duplicate afternoon+evening `cooking-low-smoke`, missing `151–200` motorbike precautions & elevated-AQI active-commute alternatives, coarse-context-blind narrow AI decisions, and missing household context/intra-category spike handling in sharing/validity (`src/data/guidance.json`, `src/lib/recommendation-engine.ts`, `src/lib/plan-personalization.ts`, `src/lib/ai-service.ts`, `src/components/action-plan/plan-card.tsx`, `src/lib/plan-validity.ts`).
- **P1-05 (`CQ-F1/F2`, `EFF-F03/F04`, High, Code Quality & Efficiency):** `zod` (~110 KB raw / ~32 KB gz) and `guidance.json` bundled into client JS; `radix-ui` barrel unoptimized & closed modals eagerly bundled + unused `Slot`; `Planner` hydration flash (`INITIAL_PLAN` + `queueMicrotask`) (`next.config.ts`, `src/app/page.tsx`, `src/components/dashboard/planner.tsx`, `src/components/dashboard/location-picker.tsx`, `src/components/ui/button.tsx`).
- **P1-06 (`TST-D01..D08`, High, Testing):** Order-dependent cache/rate-limit leakage across integration tests (`22.57`) and missing unit/integration/E2E coverage for budgets, commutes, DST, `/api/locations` errors, `415`/`429`, Share/outage axe scans, and 320px checkbox interaction (`tests/integration/routes.test.ts`, `tests/unit/*.test.ts`, `tests/e2e/planner.spec.ts`).
- **P1-07 (`SEC-2-01/02`, `SEC-3-02`, `SEC-4-01`, `F-PA-07`, Medium, Security & Resilience):** Open-Meteo geocoder/forecast schemas fail on `null` fields or float `us_aqi` or `current` with `us_aqi: null`; unconditional `reasoning_effort: "low"` breaks non-reasoning `GROQ_MODEL` overrides; `POST /api/generate-plan` throttles before structural checks and lacks hard cap on `buckets`; unlogged upstream failures (`src/lib/air-quality.ts`, `src/lib/schemas.ts`, `src/lib/api.ts`, `src/lib/ai-service.ts`, `src/app/api/*`).
- **P2-01 (`EFF-F01/02/05/06`, `SEC-4-02`, `CQ-F7/F8`, Medium, Efficiency & Code Quality):** Uncached `Intl.DateTimeFormat`, multi-pass normalization/window scans, linear reverse formatting in `forecastChanged`, FIFO forecast cache & un-canonicalized geocoding queries, `Cache-Control: no-store` on `/api/locations`, per-minute full-tree re-renders, `generating` resetting 600s polling, unrounded SVG coordinates, duplicated schemas/thresholds (`src/lib/forecast.ts`, `src/lib/air-quality.ts`, `src/lib/plan-validity.ts`, `src/components/dashboard/forecast-card.tsx`, `src/components/dashboard/planner.tsx`).
- **P2-02 (`ACC-F3..F8`, `CQ-F4`, Medium, Accessibility & UX):** 320px SVG aspect distortion & `"AQI"`/`"240"` overlap, silent Share dialog copy feedback, clipped `.city-results` focus outlines & missing `overscroll-behavior: contain`, `< 24px` standalone links & `px` font sizing, missing form `name`/`autoComplete`/`spellCheck`, mobile header Tab-order jump, LocationPicker 400 vs 503 conflation, `/favicon.ico` 404 (`src/components/dashboard/forecast-card.tsx`, `src/app/globals.css`, `src/components/action-plan/plan-card.tsx`, `src/components/dashboard/location-picker.tsx`, `src/components/profile/profile-form.tsx`, `src/components/dashboard/planner.tsx`).
- **P4-01 (`SEC-3-01`, Informational — Deferred Intentionally):** Static CSP omits nonces (`'unsafe-inline'` retained) and HSTS is omitted from `next.config.ts` so `/` stays statically prerendered and local HTTP tests remain unbroken; Vercel serves HSTS at the edge and React renders plain escaped text.

---

## 6. Resumed audit and Git verification

The requested branch started at `0b72afa`, one local commit ahead of `origin/antigravity/competition-final-optimization` at `399d6fb`. The working tree already contained owner edits for time zone formatter reuse and action deduplication. This pass included both edits. The earlier optimization landed through PR #4, which failed CI on an ambiguous `No cities found.` Playwright locator. The selector matched the visible message and the live region. PR #5 reverted the optimization. A fresh fetch put `origin/main` at `ce6ae64`, whose tree matched the earlier `971c0f5` baseline. GitHub reports successful CI for `ce6ae64`. [PR #4](https://github.com/shrguhaneogi-pixel/smogwise-ai/pull/4) · [Failed optimization CI](https://github.com/shrguhaneogi-pixel/smogwise-ai/actions/runs/46272772894) · [PR #5](https://github.com/shrguhaneogi-pixel/smogwise-ai/pull/5) · [Passing main CI](https://github.com/shrguhaneogi-pixel/smogwise-ai/actions/runs/46273301035)

The PR branch starts from `ce6ae64`, reapplies the reverted optimization tree and carries the verified local fixes. Git confirmed the old source tip `75904e6` and the reconciled source tip `ee2c2ac` have identical trees. The original local tip is preserved as `codex/competition-optimization-original`. The remote feature tip and current `origin/main` are both ancestors of the prepared branch. An ordinary fast-forward push and a PR into `main` will show the restored changes together with the fixes.

This pass used Windows, Node 24.19.0, npm 11.17.0, Next.js 16.4.6, Vitest 4.1.12, Playwright 1.65.1 and installed Chrome. ESLint, TypeScript, 59 Vitest tests, 6 Playwright tests and the production build passed on the resumed tree before remediation. npm reported zero known vulnerabilities. The resumed commit had 1,893,877 tracked bytes. The baseline build and benchmarks included the existing uncommitted owner edits where indicated below.

Three independent read-only reviewers covered the six criteria using code-reviewer, Vercel React best practices, Codex Security finding-discovery, and Web Interface Guidelines. A fresh verifier independently challenged the combined changes. Superpowers informed the separation of review and implementation, and simplify guided the unused button path removal. The installed Antigravity workflow runner and hosted WarpGrep execution were unavailable in this Codex session. Codex agent delegation and `rg` supplied those functions. Graphify extracted 194 AST nodes and 537 relationships from 27 source and test files outside the repository. The graph traced plan generation to the rule engine and the browser planner to validity checks. Two test files yielded no AST symbols. The browser-use instructions were reviewed and Playwright supplied browser execution because the standalone browser CLI was unavailable. This was a local defensive review using source inspection, controlled fixtures and targeted checks. [Web Interface Guidelines](https://raw.githubusercontent.com/vercel-labs/web-interface-guidelines/main/command.md) · [Next.js production checklist](https://nextjs.org/docs/app/guides/production-checklist) · [OWASP ASVS](https://owasp.org/www-project-application-security-verification-standard/)

## 7. Confirmed findings and changes

The six new regression cases failed on the resumed implementation and passed with the fixes. The register records the triggering conditions, consequences, correction and checks that cover neighboring behavior.

| ID and severity | Evidence and user impact | Correction and verification |
|---|---|---|
| R-01 · P0 · Alignment · REPRODUCED | An allowed AI choice produced an unconditional window-closing instruction and treated a relative AQI dip as enough to air out. Related cards recommended sealing rooms without consistent heat and ventilation conditions. A household could follow the text despite overheating or accumulating fumes. [AI summary](../src/lib/plan-personalization.ts#L43) · [Indoor catalog](../src/data/guidance.json#L101) | Bound the summary and cards to indoor heat, cooking fumes, required ventilation and local advice. Retained budget and equipment distinctions. The safety regression checks the actual parsed summary and cards. The existing heat-and-cooking-fumes assertion caught an earlier wording draft and still passes. [Recommendation tests](../tests/unit/recommendation.test.ts) · [EPA smoke and heat guidance](https://www.epa.gov/wildfire-smoke-course/preparing-smoke-and-heat) |
| R-02 · P1 · Alignment · REPRODUCED | At current AQI 180 and scheduled AQI 350, a future warning suppressed the current warning. Context also told a child household to shorten outdoor play beneath a hazardous-level warning. The current alert compared against unrelated future cards. [Rules](../src/lib/recommendation-engine.ts) | Evaluate the current period independently of scheduled activity. Sensitivity context now explains exposure without issuing a second instruction. Tests preserve both time-specific warnings and verify the action cap for varied profiles. [Recommendation tests](../tests/unit/recommendation.test.ts) · [AirNow particle pollution guide](https://www.airnow.gov/sites/default/files/2023-03/air-quality-guide-for-particle-pollution_0.pdf) |
| R-03 · P1 · Alignment and AI safety · REPRODUCED | At a scheduled AQI 350 with current AQI 60, the motorbike branch selected only its usual respirator card. At a scheduled AQI 240, general cyclists could still receive the usual cycling choice as the AI alternative. The enum gate relied on unrelated severe cards and missed the general-household case. [Rules](../src/lib/recommendation-engine.ts#L80) · [AI decision options](../src/lib/plan-personalization.ts#L13) | Severe motorbike trips receive an immutable deferral step. Severe active trips retain the immutable shift step and drop the usual active trip from the allowed choices. The private commute remains conditional on practicality and today's precautions. Test hazardous motorbike, severe cycling, and a milder commute with an unrelated hazardous activity. Two valid route fixtures choose different private commute options and preserve both mandatory cards. [Recommendation tests](../tests/unit/recommendation.test.ts) · [Route tests](../tests/integration/routes.test.ts) |
| R-04 · P2 · Code quality and forecast integrity · REPRODUCED | A partial sample 15 minutes before the latest hourly snapshot displayed earlier PM2.5 beside later AQI and PM10, under the earlier time. [Normalization](../src/lib/air-quality.ts#L64) | Fill missing fields only from a matching timestamp. When the distinct current snapshot lacks AQI and the hour has it, use the whole hourly snapshot. Regressions check both replacement and retained nulls with staggered timestamps. Existing tests check same-time completion and missing readings. [Forecast tests](../tests/unit/forecast.test.ts) |
| R-05 · P3 · Alignment · REPRODUCED | For a sensitive household, the lowest average pair from `20, 111, 98, 100` exceeded the peak ceiling. The app lost an available second pair while its generic fallback remained conservative. [Window selection](../src/lib/forecast.ts#L100) | Apply the ceiling during ventilation candidate selection. Preserve the dashboard's relative comparison. A test verifies both results on the same fixture. [Forecast tests](../tests/unit/forecast.test.ts) |
| R-06 · P2 · Efficiency · VERIFIED | The owner's formatter memoization improved local timing, but the three maps had no explicit limit. Hosting can keep a worker alive across many selected cities. [Time zone formatting](../src/lib/forecast.ts#L16) | Cap each formatter cache at 64 entries and retain deduplication of actions by rule, daypart and time. The independent probe confirmed eviction after 65 supported zones and unchanged output after rebuilding. DST, forecast, action and validity tests passed. |
| R-07 · P3 · Code quality · VERIFIED | The shared button component exposed an unused `asChild` path. Only Radix dialog wrappers use that prop. [Button](../src/components/ui/button.tsx) | Use the native button path for all existing callers. The city picker, share dialog, keyboard focus and 320 px browser cases passed. Shared Radix dialog code still uses its own slot path. |
| R-08 · P1 · Testing and release · VERIFIED | PR #4's test matched two elements and stopped CI. The revert made a three-dot comparison against `main` omit the original changes. [Failed CI](https://github.com/shrguhaneogi-pixel/smogwise-ai/actions/runs/46272772894) | Preserved the owner fix targeting the complete visible description. The six Chrome specs passed on both the resumed and repaired trees. Restored the earlier changes on current `main` locally and verified Git ancestry and source tree equality. [Browser tests](../tests/e2e/planner.spec.ts) |

The route quota test title now describes the cross-site requests it exercises. Structural validation after the cheap header checks intentionally takes a slot, which bounds the work spent reading malformed bodies. A hypothetical plan overflow from safety text was rejected. The schema allows 500-character reasons and the independent test exercised 16,368 valid plans, checking limits and preservation of every required candidate. Additional client/server splitting and nonce CSP work remained outside this focused change.

## 8. Frozen rubric re-evaluation

Historical values from §4 remain on record. The local comparison below scores the resumed branch and the candidate with the same weights and anchors. Credits in the evidence table are fractions of the fixed subcriterion allocations from §3.

| Criterion | Weight | Resumed | Candidate | Change | Evidence confidence |
|---|---:|---:|---:|---:|---|
| Code Quality | 30% | 75.00 | 81.25 | +6.25 | High for reviewed contracts |
| Problem Statement Alignment | 30% | 78.75 | 93.75 | +15.00 | High for rules, limited live AI sample |
| Security | 15% | 75.00 | 86.25 | +11.25 | High for scoped controls, limited production scope |
| Efficiency | 15% | 87.50 | 93.75 | +6.25 | High for controlled local measurements |
| Testing | 5% | 75.00 | 86.25 | +11.25 | High for local gates and failure fixtures |
| Accessibility | 5% | 87.50 | 87.50 | 0.00 | Moderate, source and Chrome only |
| **Weighted engineering proxy** | **100%** | **78.63** | **88.19** | **+9.56** | **Candidate code and local execution** |

| Subcriteria | Resumed → candidate | Evidence for credit and remaining deductions |
|---|---|---|
| CQ-1, CQ-2, CQ-4 | .75 → .75 each | Routes isolate provider credentials and rules stay testable. The client planner still owns several side effects and includes validation and demo rules in the initial bundle. |
| CQ-3 | .75 → 1 | Forecast metadata and reading now agree, and the shared schemas validate both provider inputs and plan outputs. The tests validate catalog entries and mixed timestamp cases. R-04. |
| PA-1 | .75 → .75 | AI changes eligible decisions in route fixtures. The successful live request followed one request that used fallback. Broader runtime reliability across providers and production remains unmeasured. |
| PA-2, PA-3, PA-4 | .75 → 1 each | Current and scheduled AQI independently drive precautions, commute choices respect exposure and availability, and ventilation and equipment wording preserve heat and source control conditions. R-01 through R-05. |
| PA-5 | 1 → 1 | Action details identify qualitative exposure or emissions impact. Chrome verifies useful sharing and disables sharing after invalidation. |
| SEC-1 | .75 → 1 | The follow-up verified the ignored private environment file, zero known-format matches in reachable commits and zero exact configured-key matches in ten client JavaScript files. This covers the repository and tested output. |
| SEC-2 | .75 → 1 | Bounded payload validation and timestamp accuracy passed negative and paired-snapshot tests. R-04. |
| SEC-3, SEC-4 | .75 → .75 each | Fixed destinations, escaped output, strict AI selection, deadlines, body caps and in-process rate limits passed static or fixture checks. Static CSP allows inline code, and cross-instance quotas depend on hosting. |
| EFF-1 | .75 → 1 | Bounded formatter reuse retained substantially lower processing times than the clean starting commit with the same fixture. R-06. |
| EFF-2 | .75 → .75 | Local gzip size fell slightly from the resumed build. Validation and illustrative rules remain in the initial JavaScript. Production Web Vitals were outside the measurement. |
| EFF-3, EFF-4 | 1 → 1 each | The route probe verifies concurrent forecast deduplication, warm cache reuse, one AI call and zero Groq calls in the fallback and demo cases. Request and completion caps are explicit. Provider-billed tokens were outside the measurement. |
| TST-1, TST-4 | .75 → 1 each | Six targeted scenarios reproduced and resolved real regressions. The rerun in random order also passed with seed `20261129`. |
| TST-2, TST-3 | .75 → .75 each | Bounded failure and timeout paths pass simulated checks. Browser tests use one engine, and simulated button and provider failures have different evidence scopes. |
| ACC-1, ACC-4 | 1 → 1 each | Heading, labels, forecast table, severity text and narrow reflow were verified in Chrome. Audited severity text background contrast spans 6.27–9.30:1. |
| ACC-2, ACC-3 | .75 → .75 each | Chrome verifies keyboard use, focus handling and dynamic states. Assistive technology, multiple browsers and broad live-device testing were outside the check. |

One implementation cycle addressed R-01 through R-08. The independent follow-up reproduced the original wording issue, passed all 48 targeted cases after correction and found no further material regression. The earlier Antigravity changes remain identifiable in `d9516c4` (provider, cache and test isolation), `56d0d6b` (household, smog and AI context), and `399d6fb` (interface and accessibility). The current follow-up did not reproduce the earlier workflow runner's execution logs.

## 9. Verification and measurements

| Gate | Resumed branch | Candidate |
|---|---|---|
| ESLint, strict TypeScript, Next.js production build | Pass | Pass |
| Vitest | 59 passed across 4 files | 65 passed across 4 files, also passing in shuffled order |
| Playwright in Chrome | 6 passed | 6 passed, including zero reported axe violations on checked states |
| `npm audit --audit-level=high` | 0 reported vulnerabilities | 0 reported vulnerabilities |
| Tracked size | 1,893,877 bytes at `0b72afa` | 1,900,091 bytes at the verified source tip `ee2c2ac`, before the report updates. Final PR tree has 1,924,828 bytes. |
| Initial JavaScript | 7 chunks, 766,269 raw bytes, 234,735 gzip bytes | 7 chunks, 766,189 raw bytes, 234,478 gzip bytes |
| Initial stylesheet | 1 file, 23,097 raw bytes, 6,370 gzip bytes | 1 file, 23,124 raw bytes, 6,381 gzip bytes |
| Credentials and connectivity | Historical evidence in §2 | Git connectivity passed. Only `.env.example` is tracked. Known-format scans of tracked files and reachable history found zero matches. No exact configured Groq key appeared in 10 client scripts, the inspected API responses, the served document, or checked local logs. |

Bundle totals use unique script and stylesheet references in the prerendered `index.html`, with Node `gzipSync` on each file. The earlier `971c0f5` historical bundle was 232,793 gzip bytes. The candidate improves on the resumed build by 257 bytes and is 1,685 bytes larger than that historical build. All tracked files fit below the 10 MB limit.

| Local processing operation | Clean `0b72afa` median / p95 ms | Candidate median / p95 ms |
|---|---:|---:|
| Normalize forecast | 0.5936 / 1.6649 | 0.3640 / 0.7413 |
| Score the relative window | 0.3003 / 0.6134 | 0.0607 / 0.1342 |
| Select recommendations | 1.4950 / 2.5420 | 0.0666 / 0.1274 |
| Construct personalization options | 0.1788 / 0.4459 | 0.0567 / 0.1795 |
| Apply personalization | 0.0197 / 0.0694 | 0.0055 / 0.0132 |
| Check material forecast change | 6.2894 / 11.4905 | 0.1242 / 0.3605 |

The comparable run used the same Node 24.19.0 process setup with TypeScript transpilation, a synthetic 48-hour Asia/Kolkata forecast at 09:15, 20 warmups and 50 timed calls per operation. Normalization received the full 48 hours. Other functions used the normalized 24-hour day. These are warm local measurements and include the benefit of the owner's uncommitted-at-resumption formatter reuse. The fixture used by §2 is unavailable for bit-for-bit replay, so its historical results stay separate.

The mocked upstream request counts matched between `0b72afa` and the candidate. Two concurrent cold forecasts made one Open-Meteo request and no Groq request. A warm forecast made zero requests. A warm AI plan made one Groq request and no Open-Meteo request. A warm keyless plan and the illustrative plan each made zero upstream requests. The metrics do not quantify live latency, emissions or provider usage quotas.

Live browser verification against the candidate used real Kolkata data. The first plan showed **Rule-based plan** while a key was configured. A controlled retry returned HTTP 200 and showed **AI-personalized** with fresh modeled data, six actions, the eligible usual commute, an approved summary, and one unchanged required precaution. Chrome recorded zero console or page errors on the successful run. An isolated keyless server with real forecast data returned a complete six-action rules plan with HTTP 200 and exact deterministic equivalence. Rejected, timed-out and malformed Groq responses are separately verified with route fixtures. The browser error state uses an intercepted application response and the upstream failure cases use server-side simulated provider responses.

## 10. Challenge 6 traceability

| Requirement | Candidate implementation and evidence |
|---|---|
| GenAI assistant | One strict Groq request ranks eligible optional actions and picks a commute and approved summary. The route tests use two different decisions and preserve mandatory actions. A real local browser displayed the AI state and a separate keyless run matched the rules. [AI service](../src/lib/ai-service.ts) · [Route tests](../tests/integration/routes.test.ts) · [Groq structured outputs](https://console.groq.com/docs/structured-outputs) |
| Families and communities | Household size, children, older adults, resources and budget affect actions. Valid plans support copy or share. The browser suites cover text fallback, a simulated native share API, city changes, profile changes, midnight and material forecast invalidation. [Profile form](../src/components/profile/profile-form.tsx) · [Plan validity](../src/lib/plan-validity.ts) · [Browser scenarios](../tests/e2e/planner.spec.ts) |
| Location and lifestyle | City selection drives modeled US AQI, PM2.5, PM10 and local hourly views. Missing and stale forecasts have separate treatment. Settings and schedule determine affected dayparts. [Forecast route](../src/app/api/air-quality/route.ts) · [Air quality normalization](../src/lib/air-quality.ts) · [Forecast chart and table](../src/components/dashboard/forecast-card.tsx) · [Open-Meteo data](https://open-meteo.com/en/docs/air-quality-api) |
| Severe winter smog | Sensitive and general cases use distinct threshold rules. Fixtures cover hazardous children, older adults, nonessential motorbike travel, severe active trips and competing current and scheduled warnings. Relative dips prompt a recheck. [Rules](../src/lib/recommendation-engine.ts) · [Recommendation tests](../tests/unit/recommendation.test.ts) |
| Low-emission routines and alternatives | Conditional transit or carpool, the usual private trip, delayed active travel and combined errands depend on schedule, safety, availability and affordability. [Approved choices](../src/lib/plan-personalization.ts) · [Transport guidance](../src/data/guidance.json) |
| Indoor air improvements | Source control, cooking exhaust, filters and ventilation adapt to household equipment, budget, heat and fumes. Profile, catalog and forecast-window tests include households with and without equipment. [Indoor guidance](../src/data/guidance.json) · [EPA indoor air guidance](https://www.epa.gov/indoor-air-quality-iaq/improving-indoor-air-quality) |
| Direct impact | Every action gives a time, step, reason and qualitative exposure or emissions impact with a source. Mandatory precautions stay ahead of optional decisions within each daypart. [Action card](../src/components/action-plan/plan-card.tsx) · [Recommendation tests](../tests/unit/recommendation.test.ts) |

## 11. Release decision and pull request handoff

- **Local technical readiness — READY.** The candidate passed the scoped quality gates, live local AI and isolated keyless workflows. The verified source commits are `75a8b3a` (restore the optimization), `27fcabd` (owner's city test fix), `9969a1d` (mandatory recommendations and safe indoor wording), `70aa513` (forecast consistency and bounded formatter reuse), and `ee2c2ac` (unused button path).
- **Production readiness for this candidate — NOT READY.** Authenticated Vercel alias and deployment records map `smogwise-ai.vercel.app` to `ce6ae6499a53c3ac58a42d5c14e6e749d6c7ea91`, production `READY`. That revision is the reverted main tree. The public home page returned HTTP 200 with CSP, HSTS, referrer policy, nosniff and permissions policy. Candidate CI and a candidate deployment remain pending. [Public app](https://smogwise-ai.vercel.app/) · [Main CI](https://github.com/shrguhaneogi-pixel/smogwise-ai/actions/runs/46273301035)
- **Competition submission readiness — NOT READY.** The organizer's public instructions differ on eligible build tools and the required narrative. The public links for the demo and narrative are pending. The historical recording shows the earlier verified release. Its playback evidence does not apply to this candidate. [Organizer guidance](https://promptwars.in/promptwarsVirtual.html) · [Submission materials](SUBMISSION.md)

**Convergence — CONVERGED for the local audit.** Reproduction, targeted fixes and independent review found no remaining material, proportionate source change. Instance-local throttling and the inline CSP are documented operational limits. Browser and axe results cover selected states in Chrome, and known-format scans and npm audit cover their stated scope. Production re-verification is required after a deploy of this candidate. [Security notes](SECURITY.md)

The PR is prepared from local `antigravity/competition-final-optimization` into `main`. Suggested title **Restore and verify competition optimization**. After authorizing publication, push the topic normally, open the PR, confirm CI for its exact head, and review the full diff before authorizing any merge. After the approved Vercel deployment, check that the alias maps to the merged SHA. In a signed-out browser, choose a live city, set the household and commute, generate once, verify **AI-personalized**, and check that a household edit disables both Copy and Share. Confirm the organizer's current tool and narrative requirements before publishing approved demo and narrative links or submitting.
