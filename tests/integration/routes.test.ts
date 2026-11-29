import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET as getAirQuality } from "@/app/api/air-quality/route";
import { POST as generatePlan } from "@/app/api/generate-plan/route";
import { GET as getLocations } from "@/app/api/locations/route";
import { getForecast, resetForecastCache } from "@/lib/air-quality";
import { limitRequest, resetRateLimits } from "@/lib/api";
import { DEFAULT_PLACE, DEFAULT_PROFILE } from "@/lib/constants";
import { DEMO_FORECAST } from "@/lib/forecast";
import { planSchema } from "@/lib/schemas";

const payload = {
  timezone: DEMO_FORECAST.timezone,
  current: { time: DEMO_FORECAST.fetchedAt, us_aqi: 178, pm2_5: 94, pm10: 142 },
  hourly: {
    time: DEMO_FORECAST.hours.map(({ time }) => time),
    us_aqi: DEMO_FORECAST.hours.map(({ aqi }) => aqi),
  },
};
const headers = { "Content-Type": "application/json" };
const planUrl = "http://localhost/api/generate-plan";
const profile = { ...DEFAULT_PROFILE, commuteTime: "10:00", activityTime: "11:00" };
const request = (latitude: number, mode: "live" | "demo" = "live") => new Request(planUrl, {
  method: "POST", headers, body: JSON.stringify({ place: { ...DEFAULT_PLACE, latitude }, profile, mode }),
});

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(DEMO_FORECAST.fetchedAt * 1000);
  resetForecastCache();
  resetRateLimits();
});

afterEach(() => vi.useRealTimers());

describe("forecast integration", () => {
  it("deduplicates concurrent fetches and provides a labeled recent cache during an outage", async () => {
    const upstream = vi.fn().mockResolvedValueOnce(Response.json(payload)).mockResolvedValueOnce(new Response("", { status: 503 }));
    vi.stubGlobal("fetch", upstream);
    const query = new Request("http://localhost/api/air-quality?latitude=21.12&longitude=88.37");
    const responses = await Promise.all([getAirQuality(query), getAirQuality(query)]);
    expect(upstream).toHaveBeenCalledTimes(1);
    for (const response of responses) {
      expect(response.headers.get("Cache-Control")).toBe("no-store");
      expect(await response.json()).toMatchObject({ status: "fresh", current: { aqi: 178 } });
    }
    vi.setSystemTime((DEMO_FORECAST.fetchedAt + 601) * 1000);
    expect(await (await getAirQuality(query)).json()).toMatchObject({ status: "stale" });
    vi.setSystemTime((DEMO_FORECAST.fetchedAt + 3601) * 1000);
    expect((await getAirQuality(query)).status).toBe(503);
  });

  it("promotes hot coordinates on cache read hit (true LRU) across 128+ entries", async () => {
    const upstream = vi.fn(async () => Response.json(payload));
    vi.stubGlobal("fetch", upstream);
    const hotCoords = { latitude: 10, longitude: 20 };
    await getForecast(hotCoords);
    for (let i = 1; i <= 120; i += 1) {
      await getForecast({ latitude: Number((10 + i * 0.1).toFixed(2)), longitude: 20 });
    }
    // Read hit promotes hotCoords to most-recently-used before adding 10 more cities (total 131 > 128)
    await getForecast(hotCoords);
    const callsBeforeExtra = upstream.mock.calls.length;
    for (let i = 121; i <= 130; i += 1) {
      await getForecast({ latitude: Number((10 + i * 0.1).toFixed(2)), longitude: 20 });
    }
    const callsAfterExtra = upstream.mock.calls.length;
    await getForecast(hotCoords);
    expect(upstream.mock.calls.length).toBe(callsAfterExtra);
    expect(callsBeforeExtra).toBe(121);
  });

  it("validates coordinates before calling the provider and enforces route rate limit", async () => {
    const upstream = vi.fn();
    vi.stubGlobal("fetch", upstream);
    expect((await getAirQuality(new Request("http://localhost/api/air-quality?latitude=200&longitude=88"))).status).toBe(400);
    expect((await getAirQuality(new Request("http://localhost/api/air-quality?latitude=22&longitude=200"))).status).toBe(400);
    expect((await getAirQuality(new Request("http://localhost/api/air-quality?latitude=22"))).status).toBe(400);
    expect(upstream).not.toHaveBeenCalled();

    resetRateLimits();
    vi.stubGlobal("fetch", vi.fn(async () => Response.json(payload)));
    for (let i = 0; i < 30; i += 1) {
      const ok = await getAirQuality(new Request("http://localhost/api/air-quality?latitude=22.56&longitude=88.36"));
      expect(ok.status).toBe(200);
    }
    const throttled = await getAirQuality(new Request("http://localhost/api/air-quality?latitude=22.56&longitude=88.36"));
    expect(throttled.status).toBe(429);
    expect(throttled.headers.get("Retry-After")).toBeTruthy();
  });

  it("declines an oversized upstream forecast before accepting its readings", async () => {
    const response = Response.json({ ...payload, padding: "a".repeat(128 * 1024) });
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(response));
    const result = await getAirQuality(new Request("http://localhost/api/air-quality?latitude=20.1&longitude=86.55"));
    expect(result.status).toBe(503);
    expect(await result.json()).toEqual({ error: "The air quality forecast is temporarily unavailable." });
  });
});

describe("location search", () => {
  it("maps geocoder results to selectable cities, tolerating null metadata and mixed bad items", async () => {
    const upstream = vi.fn().mockResolvedValue(Response.json({
      results: [
        { ...DEFAULT_PLACE, admin1: "West Bengal" },
        { id: 1880252, name: "Singapore", admin1: null, country: "Singapore", latitude: 1.29, longitude: 103.85 },
        { id: 2, name: "Broken", admin1: "", country: null, latitude: 10, longitude: 10 },
      ],
    }));
    vi.stubGlobal("fetch", upstream);
    const response = await getLocations(new Request("http://localhost/api/locations?q=%20Kolkata%20"));
    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("public, max-age=3600, s-maxage=86400, stale-while-revalidate=86400");
    expect(await response.json()).toEqual({
      places: [
        DEFAULT_PLACE,
        { id: 1880252, name: "Singapore", country: "Singapore", latitude: 1.29, longitude: 103.85 },
      ],
    });
    const calledUrl = String(upstream.mock.calls[0][0]);
    expect(calledUrl).toMatch(/^https:\/\/geocoding-api\.open-meteo\.com\//);
    expect(calledUrl).toContain("name=kolkata");
  });

  it("validates query parameters, handles upstream 503, and enforces rate limits", async () => {
    const upstream = vi.fn().mockResolvedValue(new Response("", { status: 503 }));
    vi.stubGlobal("fetch", upstream);
    expect((await getLocations(new Request("http://localhost/api/locations?q=a"))).status).toBe(400);
    expect((await getLocations(new Request("http://localhost/api/locations?q=Delhi!"))).status).toBe(400);
    expect((await getLocations(new Request(`http://localhost/api/locations?q=${encodeURIComponent(" ".repeat(119) + "ab")}`))).status).toBe(400);
    expect(upstream).not.toHaveBeenCalled();

    const failed = await getLocations(new Request("http://localhost/api/locations?q=Delhi"));
    expect(failed.status).toBe(503);
    expect(failed.headers.get("Cache-Control")).toBe("no-store");

    resetRateLimits();
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ results: null })));
    for (let i = 0; i < 30; i += 1) {
      const ok = await getLocations(new Request("http://localhost/api/locations?q=Delhi"));
      expect(ok.status).toBe(200);
      expect(await ok.json()).toEqual({ places: [] });
    }
    expect((await getLocations(new Request("http://localhost/api/locations?q=Delhi"))).status).toBe(429);
  });
});

describe("plan generation", () => {
  it("returns a clearly labeled offline example without calling either provider", async () => {
    const upstream = vi.fn();
    vi.stubGlobal("fetch", upstream);
    const response = await generatePlan(request(22.56, "demo"));
    expect(await response.json()).toMatchObject({ forecast: { status: "demo" }, plan: { source: "demo" } });
    expect(upstream).not.toHaveBeenCalled();
  });

  it("uses one structured request per plan and makes different valid commute decisions", async () => {
    vi.stubEnv("GROQ_API_KEY", "mock-key");
    vi.stubEnv("GROQ_MODEL", "");
    let aiRequests = 0;
    const upstream = vi.fn(async (url: URL | string, options: RequestInit) => {
      if (String(url).includes("air-quality-api")) return Response.json(payload);
      aiRequests++;
      expect(url).toBe("https://api.groq.com/openai/v1/chat/completions");
      const input = JSON.parse(String(options.body));
      expect(input.model).toBe("openai/gpt-oss-20b");
      expect(input.reasoning_effort).toBe("low");
      expect(input.response_format.json_schema.strict).toBe(true);
      const { required, properties, additionalProperties } = input.response_format.json_schema.schema;
      expect(required).toEqual(Object.keys(properties));
      expect(additionalProperties).toBe(false);
      const context = JSON.parse(input.messages[1].content);
      expect(input.messages[1].content).not.toContain("Kolkata");
      expect(context.profile).not.toHaveProperty("activityTime");
      expect(context.profile).not.toHaveProperty("commuteTime");
      expect(context.conditions).toEqual({
        aqiBand: "unhealthy",
        peakBand: "unhealthy",
        dominantPollutant: "pm25",
        daypartNow: "morning",
      });
      expect(properties.morning.enum).not.toContain("avoid-prolonged");
      const choices = {
        commuteOption: aiRequests === 1 ? "conditional_transit" : "conditional_carpool",
        morning: "keep_current_commute", afternoon: "keep_rule_order", evening: "keep_rule_order",
        summaryFact: "budget", tradeoff: "commute",
      };
      return Response.json({ choices: [{ finish_reason: "stop", message: { content: JSON.stringify(choices) } }] });
    });
    vi.stubGlobal("fetch", upstream);
    const first = planSchema.parse((await (await generatePlan(request(22.57))).json()).plan);
    const second = planSchema.parse((await (await generatePlan(request(22.57))).json()).plan);
    expect(aiRequests).toBe(2);
    expect(upstream).toHaveBeenCalledTimes(3);
    expect(first).toMatchObject({ source: "ai", forecastStatus: "fresh" });
    expect(first.note).toContain("no-extra-spending budget");
    expect(first.actions.slice(0, 2)).toEqual(second.actions.slice(0, 2));
    expect(first.actions.slice(0, 2)).toMatchObject([
      { id: "avoid-prolonged", when: "While this AQI level persists", why: expect.stringContaining("178") },
      { id: "avoid-prolonged", when: "11:00 AM", why: expect.stringContaining("164") },
    ]);
    expect(first.actions[2]).toMatchObject({ id: "conditional_transit", why: expect.stringContaining("adds no cost") });
    expect(second.actions[2]).toMatchObject({ id: "conditional_carpool", why: expect.stringContaining("existing ride") });
    expect(first.actions.slice(3)).toEqual(second.actions.slice(3));
  });

  it("personalizes active-commute alternatives via Groq without leaking location or schedule times", async () => {
    vi.stubEnv("GROQ_API_KEY", "mock-key");
    const cycleProfile = { ...DEFAULT_PROFILE, commute: "cycle" as const, commuteTime: "10:00", activity: "none" as const };
    const upstream = vi.fn(async (url: URL | string, options: RequestInit) => {
      if (String(url).includes("air-quality-api")) return Response.json(payload);
      const body = JSON.parse(String(options.body));
      expect(body.messages[1].content).not.toContain("Kolkata");
      expect(body.messages[1].content).not.toContain("10:00");
      expect(body.response_format.json_schema.schema.properties.commuteOption.enum).toEqual([
        "keep_active_commute",
        "conditional_remote_or_shift",
      ]);
      return Response.json({
        choices: [{
          finish_reason: "stop",
          message: {
            content: JSON.stringify({
              commuteOption: "keep_active_commute",
              morning: "keep_rule_order",
              afternoon: "keep_rule_order",
              evening: "keep_rule_order",
              summaryFact: "winter_smog",
              tradeoff: "commute",
            }),
          },
        }],
      });
    });
    vi.stubGlobal("fetch", upstream);
    const response = await generatePlan(new Request(planUrl, {
      method: "POST",
      headers,
      body: JSON.stringify({ place: DEFAULT_PLACE, profile: cycleProfile, mode: "live" }),
    }));
    const plan = planSchema.parse((await response.json()).plan);
    expect(plan.source).toBe("ai");
    expect(plan.actions.some(({ id }) => id === "active-commute")).toBe(true);
    expect(plan.note).toContain("Winter inversions");
  });

  it("omits reasoning_effort when GROQ_MODEL overrides to a non-reasoning model", async () => {
    vi.stubEnv("GROQ_API_KEY", "mock-key");
    vi.stubEnv("GROQ_MODEL", "llama-3.3-70b-versatile");
    const upstream = vi.fn(async (url: URL | string, options: RequestInit) => {
      if (String(url).includes("air-quality-api")) return Response.json(payload);
      const body = JSON.parse(String(options.body));
      expect(body.model).toBe("llama-3.3-70b-versatile");
      expect(body).not.toHaveProperty("reasoning_effort");
      return Response.json({
        choices: [{
          finish_reason: "stop",
          message: {
            content: JSON.stringify({
              commuteOption: "conditional_transit",
              morning: "keep_rule_order", afternoon: "keep_rule_order", evening: "keep_rule_order",
              summaryFact: "budget", tradeoff: "commute",
            }),
          },
        }],
      });
    });
    vi.stubGlobal("fetch", upstream);
    const plan = planSchema.parse((await (await generatePlan(request(22.57))).json()).plan);
    expect(plan.source).toBe("ai");
  });

  it("rejects unknown choices, attempts to rank a required action, and truncated length responses", async () => {
    vi.stubEnv("GROQ_API_KEY", "mock-key");
    const choices = {
      commuteOption: "conditional_transit", morning: "avoid-prolonged", afternoon: "keep_rule_order",
      evening: "keep_rule_order", summaryFact: "budget", tradeoff: "commute",
    };
    const upstream = vi.fn().mockImplementation(async (url: URL | string) => {
      if (String(url).includes("air-quality-api")) return Response.json(payload);
      return Response.json({ choices: [{ finish_reason: "stop", message: { content: JSON.stringify(choices) } }] });
    });
    vi.stubGlobal("fetch", upstream);
    const first = planSchema.parse((await (await generatePlan(request(22.57))).json()).plan);
    expect(first.source).toBe("rules");
    choices.morning = "keep_rule_order";
    choices.commuteOption = "unapproved_trip";
    const second = planSchema.parse((await (await generatePlan(request(22.57))).json()).plan);
    expect(second).toEqual(first);
    expect(second.actions.some(({ id }) => id === "keep_current_commute")).toBe(true);

    vi.stubGlobal("fetch", vi.fn().mockImplementation(async (url: URL | string) => {
      if (String(url).includes("air-quality-api")) return Response.json(payload);
      return Response.json({ choices: [{ finish_reason: "length", message: { content: "{}" } }] });
    }));
    const truncated = planSchema.parse((await (await generatePlan(request(22.57))).json()).plan);
    expect(truncated.source).toBe("rules");
  });

  it("uses a complete fallback without calling Groq when the key is missing", async () => {
    vi.stubEnv("GROQ_API_KEY", "");
    const upstream = vi.fn().mockResolvedValue(Response.json(payload));
    vi.stubGlobal("fetch", upstream);
    const result = planSchema.parse((await (await generatePlan(request(22.6))).json()).plan);
    expect(result.source).toBe("rules");
    expect(new Set(result.actions.map(({ period }) => period))).toEqual(new Set(["morning", "afternoon", "evening"]));
    expect(upstream).toHaveBeenCalledTimes(1);
  });

  it("handles cached stale forecast during outage and falls back if forecast fails or model is malformed", async () => {
    vi.stubEnv("GROQ_API_KEY", "mock-key");
    let groqCalls = 0;
    const upstream = vi.fn(async (url: URL | string) => {
      if (String(url).includes("air-quality-api")) {
        return upstreamForecastOk ? Response.json(payload) : new Response("", { status: 503 });
      }
      groqCalls += 1;
      return Response.json({
        choices: [{ finish_reason: "stop", message: { content: '{"focus":"budget","invented":"AQI 0"}' } }],
      });
    });
    let upstreamForecastOk = true;
    vi.stubGlobal("fetch", upstream);

    await getAirQuality(new Request("http://localhost/api/air-quality?latitude=22.58&longitude=88.36304"));
    upstreamForecastOk = false;
    vi.setSystemTime((DEMO_FORECAST.fetchedAt + 601) * 1000);
    const stalePlan = await (await generatePlan(request(22.58))).json();
    expect(stalePlan).toMatchObject({ forecast: { status: "stale" }, plan: { source: "rules", forecastStatus: "stale" } });
    expect(groqCalls).toBe(1);

    vi.setSystemTime((DEMO_FORECAST.fetchedAt + 3601) * 1000);
    const result = await (await generatePlan(request(22.58))).json();
    expect(result).toMatchObject({ forecast: null, plan: { source: "rules", forecastStatus: "unavailable" } });
    expect(groqCalls).toBe(2);
    expect(upstream).toHaveBeenCalledTimes(5);
    expect(JSON.stringify(result)).not.toContain("AQI 0");
  });

  it("keeps the rule-based plan when Groq rejects a request or times out or returns oversized body", async () => {
    vi.stubEnv("GROQ_API_KEY", "mock-key");
    vi.stubGlobal("fetch", vi.fn().mockRejectedValueOnce(new Error("network")).mockResolvedValueOnce(new Response("", { status: 429 })));
    expect(await (await generatePlan(request(22.59))).json()).toMatchObject({ plan: { source: "rules" } });

    const timeoutUpstream = vi.fn()
      .mockResolvedValueOnce(Response.json(payload))
      .mockRejectedValueOnce(new DOMException("Provider deadline elapsed", "TimeoutError"));
    vi.stubGlobal("fetch", timeoutUpstream);
    expect(await (await generatePlan(request(23))).json()).toMatchObject({ forecast: { status: "fresh" }, plan: { source: "rules" } });
    expect(timeoutUpstream.mock.calls[1][1].signal).toBeInstanceOf(AbortSignal);
    expect(timeoutUpstream).toHaveBeenCalledTimes(2);

    const oversizedUpstream = vi.fn()
      .mockResolvedValueOnce(Response.json(payload))
      .mockResolvedValueOnce(new Response(" ".repeat(128 * 1024 + 1)));
    vi.stubGlobal("fetch", oversizedUpstream);
    expect(await (await generatePlan(request(23.01))).json()).toMatchObject({ forecast: { status: "fresh" }, plan: { source: "rules" } });
    expect(oversizedUpstream).toHaveBeenCalledTimes(2);
  });

  it("rejects invalid POSTs and preserves plan quota after cross-site requests", async () => {
    const wrongType = new Request(planUrl, { method: "POST", headers: { "Content-Type": "text/plain" }, body: "{}" });
    const emptyBody = new Request(planUrl, { method: "POST", headers });
    const oversized = new Request(planUrl, { method: "POST", headers, body: "a".repeat(4097) });
    const malformed = new Request(planUrl, { method: "POST", headers, body: "{" });
    const badSchema = new Request(planUrl, { method: "POST", headers, body: JSON.stringify({ mode: "live" }) });
    const crossSite = new Request(planUrl, { method: "POST", headers: { ...headers, "sec-fetch-site": "cross-site" }, body: "{}" });

    expect((await generatePlan(wrongType)).status).toBe(415);
    expect((await generatePlan(emptyBody)).status).toBe(400);
    expect((await generatePlan(oversized)).status).toBe(413);
    expect((await generatePlan(malformed)).status).toBe(400);
    expect((await generatePlan(badSchema)).status).toBe(400);
    expect((await generatePlan(crossSite)).status).toBe(403);

    // Cross-site requests fail before taking a slot in the per-client plan quota.
    for (let i = 0; i < 26; i += 1) {
      expect((await generatePlan(new Request(planUrl, { method: "POST", headers: { ...headers, "sec-fetch-site": "cross-site" }, body: "{}" }))).status).toBe(403);
    }
    expect((await generatePlan(request(22.56, "demo"))).status).toBe(200);
  });

  it("counts UTF-8 bytes across chunks without a Content-Length header", async () => {
    const encoder = new TextEncoder();
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(encoder.encode('{"padding":"'));
        controller.enqueue(encoder.encode("é".repeat(1500)));
        controller.enqueue(encoder.encode("é".repeat(600) + '"}'));
        controller.close();
      },
    });
    const init = { method: "POST", headers, body, duplex: "half" as const };
    const chunked = new Request(planUrl, init);
    expect(chunked.headers.get("content-length")).toBeNull();
    expect((await generatePlan(chunked)).status).toBe(413);
  });

  it("isolates Vercel forwarded clients and throttles repeated plan requests with Retry-After", async () => {
    vi.stubEnv("VERCEL", "1");
    const clientA = new Request(planUrl, { method: "POST", headers: { ...headers, "x-vercel-forwarded-for": "198.51.100.1" } });
    const clientB = new Request(planUrl, { method: "POST", headers: { ...headers, "x-vercel-forwarded-for": "198.51.100.2" } });
    expect(limitRequest(clientA, "test-plan", 1, 5)).toBeNull();
    expect(limitRequest(clientA, "test-plan", 1, 5)?.status).toBe(429);
    expect(limitRequest(clientB, "test-plan", 1, 5)).toBeNull();

    for (let i = 0; i < 8; i += 1) {
      expect((await generatePlan(new Request(planUrl, {
        method: "POST",
        headers: { ...headers, "x-vercel-forwarded-for": "203.0.113.10" },
        body: JSON.stringify({ place: DEFAULT_PLACE, profile, mode: "demo" }),
      }))).status).toBe(200);
    }
    const limited = await generatePlan(new Request(planUrl, {
      method: "POST",
      headers: { ...headers, "x-vercel-forwarded-for": "203.0.113.10" },
      body: JSON.stringify({ place: DEFAULT_PLACE, profile, mode: "demo" }),
    }));
    expect(limited.status).toBe(429);
    expect(limited.headers.get("Retry-After")).toBeTruthy();

    // Advance 61s to verify bucket expiry reset
    vi.setSystemTime((DEMO_FORECAST.fetchedAt + 61) * 1000);
    expect((await generatePlan(new Request(planUrl, {
      method: "POST",
      headers: { ...headers, "x-vercel-forwarded-for": "203.0.113.10" },
      body: JSON.stringify({ place: DEFAULT_PLACE, profile, mode: "demo" }),
    }))).status).toBe(200);
  });
});
