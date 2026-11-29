# MVP coverage

| Requirement | Implementation |
| --- | --- |
| City-level air quality | City search, current US AQI, PM2.5 and PM10, and an hourly chart with a text table. |
| Household profile | Household size and composition, commute and outdoor activity times, available equipment and budget. |
| Daily routine and severe smog | Morning, afternoon and evening guidance with deterministic AQI precautions and optional Groq priority decisions. |
| Indoor air | Cooking fumes, incense, ventilation and filtration advice that adapts to available equipment. |
| Lower-emission alternatives | Conditional public transport and existing carpools, a keep-current-commute default, combined errands and active travel precautions. |
| Explain and share | Timing, rationale, qualitative impact and a source per action. Copy, native sharing or shareable text for current plans. |
| Failure handling | Illustrated example mode, bounded forecast caching and a clearly labeled rule-based plan. |
| Accessibility | Labeled fields, keyboard navigation, dialogs, a textual chart equivalent, severity labels and reduced motion. |

The app uses city-level model estimates on the US AQI scale. Local measurements and advisories can differ from the modeled forecast.
