# Security and privacy

- Set `GROQ_API_KEY` in server environment variables. Local environment files are ignored by Git. The browser receives only the assembled plan and forecast.
- The app accepts city-level preferences and coarse household selections. The Groq request contains household flags, travel and activity categories, resources, budget and eligible decisions. The request omits the city name, coordinates, geocoder text and exact departure and activity times.
- Zod validates the API inputs and outputs. Plan generation reads at most 4 KiB of JSON and rejects cross-site browser POSTs and unsupported media types. The app renders plain React text.
- Upstream calls use fixed HTTPS destinations, reject redirects and impose deadlines. The application reads at most 128 KiB of an upstream JSON body before parsing. Plan responses are marked `no-store`.
- Request throttling uses short-lived counters. When deployed on Vercel, a process-salted hash of the Vercel-provided client IP identifies a bucket. The app uses a shared client bucket elsewhere. Limits apply per running instance. [Vercel request headers](https://vercel.com/docs/headers/request-headers).
- A same-origin content security policy restricts remote scripts, frames and connections. Inline script and style permissions support Next.js hydration and code-rendered styles. Production omits the development permission for evaluated scripts.

Rate limits and the forecast cache are instance-local. The hosting platform supplies connection handling and aggregate quota enforcement. Browser preferences can be cleared through the browser’s site data controls. See the [evaluation](EVALUATION.md) for the scope and limitations of verification.
