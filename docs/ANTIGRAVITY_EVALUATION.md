# SmogWise AI — Antigravity Evaluation, Remediation & Verification Report

> **Note:** Numeric scores in this report use a transparent **internal proxy rubric** for engineering comparison only and are **not** official Challenge 6 competition scoring results. Historical Codex work on `main` through `971c0f5` is preserved separately in [docs/EVALUATION.md](EVALUATION.md).

## 1. Verified Baseline Revision

- **Starting `main` HEAD:** `971c0f5c676ef8d89d67ce9fbc1cac70626d2dfd` (`Merge pull request #3 from shrguhaneogi-pixel/codex/smogwise-release`)
- **Remote `origin` connectivity:** Verified (`git ls-remote origin` matched `971c0f5` on `HEAD` and `refs/heads/main`)
- **Evaluation branch:** `antigravity/competition-final-optimization` (branched from `971c0f5`)
- **Initial working tree:** Clean (`main...origin/main`, zero owner uncommitted changes)
- **Tracked repository size (`HEAD`):** `1,837,111` bytes (~1.75 MiB / 1.84 MB, well below the 10 MB cap)

## 2. Environment and Tools Used

- **OS & Runtime:** Windows (`win32 x64`), Node.js `v24.19.0`, npm `11.17.0`, Next.js `16.4.6`, Vitest `4.1.12`, Playwright `1.58.0` (`PLAYWRIGHT_CHANNEL=chrome`), Python `3.14.0`
- **Local configuration:** `.env.local` present (untracked) with `GROQ_API_KEY` set (length 56; secret never printed or logged)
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

*Remediation batches, independent verification passes, and final convergence evidence follow below.*
