# Security and privacy

- Set `GROQ_API_KEY` in server environment variables. Local environment files are ignored by Git. The browser receives only the assembled plan and forecast.
- The app accepts city-level preferences. It asks for neither household member names nor addresses. The Groq request excludes the city name, coordinates and geocoder search text.
- Zod validates the API inputs and outputs. Plan generation reads at most 4 KiB of JSON and rejects cross-site browser POSTs and unsupported media types. The app renders plain React text.
- Upstream calls use fixed HTTPS destinations, reject redirects and impose deadlines. Plan responses are marked `no-store`.
- Request throttling uses short-lived counters. When deployed on Vercel, a process-salted hash of the Vercel-provided client IP identifies a bucket. The app uses a shared client bucket elsewhere. Limits apply per running instance. [Vercel request headers](https://vercel.com/docs/headers/request-headers).
- A same-origin content security policy restricts remote scripts, frames and connections. Inline script and style permissions support Next.js hydration and code-rendered styles.

Use the hosting platform’s logs and quotas to monitor deployed traffic. Browser preferences can be cleared through the browser’s site data controls.
