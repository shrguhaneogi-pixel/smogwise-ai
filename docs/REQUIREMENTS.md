# MVP coverage

| Requirement | Implementation |
| --- | --- |
| City-level air quality | City search, current US AQI, PM2.5 and PM10, and an hourly chart with a text table. |
| Household profile | Household size and composition, commute and outdoor activity times, available equipment and budget. |
| Daily routine | Morning, afternoon and evening guidance selected by rules with optional Groq personalization. |
| Indoor air | Cooking fumes, incense, ventilation and filtration advice that adapts to available equipment. |
| Lower-emission alternatives | Public transport, carpooling, combining errands and practical active travel adjustments. |
| Explain and share | Timing, rationale, qualitative impact and a guidance source per action. Copy, native sharing or shareable text. |
| Failure handling | Illustrated example mode, bounded forecast caching and a clearly labeled rule-based plan. |
| Accessibility | Labeled fields, keyboard navigation, dialogs, a textual chart equivalent, severity labels and reduced motion. |

The app uses city-level model estimates on the US AQI scale. Local measurements and advisories can differ from the modeled forecast.
