# Building SmogWise AI around everyday air-quality decisions

*Draft for owner review.*

Checking an AQI can tell a family the air is poor. It takes more work to decide whether to move the morning walk, change the commute or deal with cooking fumes at home. I scoped SmogWise AI around those choices. A household selects a city and describes its routine, then gets a daypart plan with a time, a reason and a qualitative explanation of the impact.

I used Codex to build the Next.js application and run the evaluation and hardening passes. Open-Meteo supplies regional CAMS forecasts, and the interface labels the index as modeled US AQI. The original version used Groq to select wording for steps that were already picked by rules. In hardening, I gave Groq a more useful decision. It can choose a workable commute alternative if a service or existing ride fits, prioritize optional actions, and summarize the trade-offs. The household can keep its usual commute when a switch is impractical.

The hardest part was deciding which choices the model could safely make. The server supplies AQI, timing, the reasons for precautions and source links. The model chooses from options already validated for the profile. The tests passed two different valid model responses through the same route. One produced a conditional transit option and the other an existing-carpool option, while each preserved the same required exposure precaution. The rules alone can still build a full plan when the key is absent or a response fails validation.

I also found that a plan could outlive its assumptions. Changing the city or household, crossing city-local midnight, or refreshing to a materially different forecast now requires a new plan before sharing. This mattered most in the browser test that opened the share dialog before a forecast category changed. The dialog closed, and the sharing controls stayed unavailable until the plan was regenerated.

Local verification finished with 51 unit and integration tests and five browser tests passing, including automated accessibility checks. I also confirmed fresh Kolkata forecasts and the complete rule-based plan in a local live-data run. GitHub hosts the original illustrative demo, which played anonymously in a fresh browser. Live Groq verification and production deployment remain pending. The [evaluation](EVALUATION.md) records the measurements and the release checks still to do. [Illustrative demo and transcript](DEMO.md).
