# Architecture

SmogWise AI is a single Next.js App Router page with three server endpoints. React manages the form and results. LocalStorage stores validated preferences on the same browser.

| Endpoint | Responsibility |
| --- | --- |
| `GET /api/locations?q=…` | Return validated city matches from Open-Meteo geocoding. |
| `GET /api/air-quality?latitude=…&longitude=…` | Return normalized AQI, PM2.5 and PM10 estimates. |
| `POST /api/generate-plan` | Fetch the forecast server-side, select actions and optionally request Groq personalization. |

## Forecast and rules

The server requests Unix timestamps and formats them using the location’s IANA time zone, including daylight saving time. Missing measurements remain missing. The forecast cache coalesces identical in-flight requests and retains up to 128 coordinate pairs. Fresh entries can be reused for ten minutes. On an outage, a recent same-day entry can be displayed as cached for up to one hour. The rule engine generates general guidance when fresh time-specific AQI is unavailable.

Rules apply US AQI category boundaries and use a more cautious threshold for households with children or older adults. A two-hour insight compares remaining modeled daytime windows. Its value describes a relative dip. Ventilation advice asks users to recheck local air quality and weather.

Indoor recommendations use EPA guidance on cooking, particle filtration and source control. Commute recommendations account for the user’s current travel mode and describe qualitative effects. [AirNow AQI](https://www.airnow.gov/aqi/aqi-basics/) · [EPA particulate matter sources](https://www.epa.gov/indoor-air-quality-iaq/sources-indoor-particulate-matter-pm) · [EPA transportation guidance](https://www.epa.gov/transportation-air-pollution-and-climate-change/what-you-can-do-reduce-pollution-vehicles-and).

## Groq boundary

The model sees the bounded profile and relevant approved choices, with forecast context only where it supports an already selected action. The server validates the returned focus and each option index. The server supplies times, AQI values, source URLs, explanations and impacts from the approved data and rules. Every successful live generation makes at most one model request.
