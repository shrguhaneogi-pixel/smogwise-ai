import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET as getAirQuality } from "@/app/api/air-quality/route";
import { POST as generatePlan } from "@/app/api/generate-plan/route";
import { GET as getLocations } from "@/app/api/locations/route";
import { DEFAULT_PLACE, DEFAULT_PROFILE } from "@/lib/constants";
import { DEMO_FORECAST } from "@/lib/forecast";
import { limitRequest } from "@/lib/api";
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

afterEach(() => vi.useRealTimers());

describe("forecast integration", () => {
  it("deduplicates concurrent fetches and provides a labeled recent cache during an outage", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(DEMO_FORECAST.fetchedAt * 1000);
    const upstream = vi.fn().mockResolvedValueOnce(Response.json(payload)).mockResolvedValueOnce(new Response("", { status: 503 }));
    vi.stubGlobal("fetch", upstream);
    const query = new Request("http://localhost/api/air-quality?latitude=21.12&longitude=88.37");
    const responses = await Promise.all([getAirQuality(query), getAirQuality(query)]);
    expect(upstream).toHaveBeenCalledTimes(1);
    for (const response of responses) {
      expect(await response.json()).toMatchObject({ status: "fresh", current: { aqi: 178 } });
    }
    vi.setSystemTime((DEMO_FORECAST.fetchedAt + 601) * 1000);
    expect(await (await getAirQuality(query)).json()).toMatchObject({ status: "stale" });
    vi.setSystemTime((DEMO_FORECAST.fetchedAt + 3601) * 1000);
    expect((await getAirQuality(query)).status).toBe(503);
  });

  it("validates coordinates before calling the provider", async () => {
    const upstream = vi.fn();
    vi.stubGlobal("fetch", upstream);
    expect((await getAirQuality(new Request("http://localhost/api/air-quality?latitude=200&longitude=88"))).status).toBe(400);
    expect(upstream).not.toHaveBeenCalled();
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
  it("maps geocoder results to selectable cities", async () => {
    const upstream = vi.fn().mockResolvedValue(Response.json({
      results: [{ ...DEFAULT_PLACE, admin1: "West Bengal" }],
    }));
    vi.stubGlobal("fetch", upstream);
    const response = await getLocations(new Request("http://localhost/api/locations?q=Kolkata"));
    expect(await response.json()).toEqual({ places: [DEFAULT_PLACE] });
    expect(String(upstream.mock.calls[0][0])).toMatch(/^https:\/\/geocoding-api\.open-meteo\.com\//);
  });
});

describe("plan generation", () => {
  let time = DEMO_FORECAST.fetchedAt;

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(time * 1000);
    time += 61;
  });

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
      expect(input.response_format.json_schema.strict).toBe(true);
      const { required, properties, additionalProperties } = input.response_format.json_schema.schema;
      expect(required).toEqual(Object.keys(properties));
      expect(additionalProperties).toBe(false);
      const context = JSON.parse(input.messages[1].content);
      expect(input.messages[1].content).not.toContain("Kolkata");
      expect(context.profile).not.toHaveProperty("activityTime");
      expect(context.profile).not.toHaveProperty("commuteTime");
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
    expect(first.actions[0]).toEqual(second.actions[0]);
    expect(first.actions[0].why).toContain("164");
    expect(first.actions[1]).toMatchObject({ id: "conditional_transit", why: expect.stringContaining("adds no cost") });
    expect(second.actions[1]).toMatchObject({ id: "conditional_carpool", why: expect.stringContaining("existing ride") });
    expect(first.actions.slice(2)).toEqual(second.actions.slice(2));
  });

  it("rejects unknown choices and attempts to rank a required action", async () => {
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

  it("falls back if the upstream forecast fails or model content is malformed", async () => {
    vi.stubEnv("GROQ_API_KEY", "mock-key");
    const upstream = vi.fn()
      .mockResolvedValueOnce(new Response("", { status: 503 }))
      .mockResolvedValueOnce(Response.json({
        choices: [{ finish_reason: "stop", message: { content: '{"focus":"budget","invented":"AQI 0"}' } }],
      }));
    vi.stubGlobal("fetch", upstream);
    const result = await (await generatePlan(request(22.58))).json();
    expect(result).toMatchObject({ forecast: null, plan: { source: "rules", forecastStatus: "unavailable" } });
    expect(JSON.stringify(result)).not.toContain("AQI 0");
  });

  it("keeps the rule-based plan when Groq rejects a request", async () => {
    vi.stubEnv("GROQ_API_KEY", "mock-key");
    vi.stubGlobal("fetch", vi.fn().mockRejectedValueOnce(new Error("network")).mockResolvedValueOnce(new Response("", { status: 429 })));
    expect(await (await generatePlan(request(22.59))).json()).toMatchObject({ plan: { source: "rules" } });
  });

  it("keeps the rule-based plan if Groq's deadline expires", async () => {
    vi.stubEnv("GROQ_API_KEY", "mock-key");
    const upstream = vi.fn()
      .mockResolvedValueOnce(Response.json(payload))
      .mockRejectedValueOnce(new DOMException("Provider deadline elapsed", "TimeoutError"));
    vi.stubGlobal("fetch", upstream);
    expect(await (await generatePlan(request(23))).json()).toMatchObject({ forecast: { status: "fresh" }, plan: { source: "rules" } });
    expect(upstream.mock.calls[1][1].signal).toBeInstanceOf(AbortSignal);
    expect(upstream).toHaveBeenCalledTimes(2);
  });

  it("keeps the rule-based plan if Groq returns an oversized body", async () => {
    vi.stubEnv("GROQ_API_KEY", "mock-key");
    const upstream = vi.fn()
      .mockResolvedValueOnce(Response.json(payload))
      .mockResolvedValueOnce(new Response(" ".repeat(128 * 1024 + 1)));
    vi.stubGlobal("fetch", upstream);
    expect(await (await generatePlan(request(23.01))).json()).toMatchObject({ forecast: { status: "fresh" }, plan: { source: "rules" } });
    expect(upstream).toHaveBeenCalledTimes(2);
  });

  it("rejects excess body sizes, malformed JSON and cross-site requests", async () => {
    const oversized = new Request(planUrl, { method: "POST", headers, body: "a".repeat(4097) });
    const malformed = new Request(planUrl, { method: "POST", headers, body: "{" });
    const crossSite = new Request(planUrl, { method: "POST", headers: { ...headers, "sec-fetch-site": "cross-site" }, body: "{}" });
    expect((await generatePlan(oversized)).status).toBe(413);
    expect((await generatePlan(malformed)).status).toBe(400);
    expect((await generatePlan(crossSite)).status).toBe(403);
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

  it("throttles repeated requests and provides a retry interval", () => {
    const input = request(22.56);
    expect(limitRequest(input, "test-plan", 1, 2)).toBeNull();
    const limited = limitRequest(input, "test-plan", 1, 2);
    expect(limited?.status).toBe(429);
    expect(limited?.headers.get("Retry-After")).toBeTruthy();
  });
});
