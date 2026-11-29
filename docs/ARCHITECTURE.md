# Architecture

SmogWise AI is a single Next.js App Router page with three server endpoints. React manages the form and results. LocalStorage stores validated preferences on the same browser.

| Endpoint | Responsibility |
| --- | --- |
| `GET /api/locations?q=…` | Return validated city matches from Open-Meteo geocoding. |
| `GET /api/air-quality?latitude=…&longitude=…` | Return normalized AQI, PM2.5 and PM10 estimates. |
| `POST /api/generate-plan` | Fetch the forecast server-side, select actions and optionally request Groq personalization. |

## Forecast and rules

The server requests Unix timestamps and formats them using the location’s IANA time zone, including daylight saving time. An empty current snapshot gives way to the matching hourly snapshot with its own time and missing values. The forecast cache coalesces identical in-flight requests and retains up to 128 coordinate pairs. Fresh entries can be reused for ten minutes. On an outage, a recent same-day entry can be displayed as cached for up to one hour. The rule engine uses general guidance where fresh time-specific AQI is unavailable.

Rules apply AirNow particle pollution precautions by US AQI category and household sensitivity. They match the exact scheduled minute to the available hourly estimate. A two-hour insight compares complete upcoming modeled daytime windows. Its value describes a relative dip. Ventilation advice also considers local conditions, indoor heat and cooking fumes. The client gates copying and sharing on the saved plan's city, profile, local date and relevant forecast severity.

Indoor recommendations use EPA guidance on cooking, particle filtration and source control. Commute recommendations account for the user’s current travel mode and describe qualitative effects. [AirNow particle pollution guide](https://www.airnow.gov/sites/default/files/2023-03/air-quality-guide-for-particle-pollution_0.pdf) · [EPA particulate matter sources](https://www.epa.gov/indoor-air-quality-iaq/sources-indoor-particulate-matter-pm) · [EPA transportation guidance](https://www.epa.gov/transportation-air-pollution-and-climate-change/what-you-can-do-reduce-pollution-vehicles-and).

## Groq boundary

The rules supply the complete default plan. The model sees coarse profile fields, forecast availability and an allowlist of decision IDs. Its strict response can select a conditional alternative to the existing commute, a priority per daypart, and a fact and trade-off for the summary. The server validates membership and assembles the result. Required precautions stay ahead of optional actions. The server supplies all times, AQI values, source URLs, explanations and impacts. Generation makes at most one model request and falls back on a missing key, timeout, refusal or invalid response.
