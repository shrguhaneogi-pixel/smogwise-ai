import { afterEach, describe, expect, it, vi } from "vitest";
import { GET as getAirQuality } from "@/app/api/air-quality/route";
import { POST as generatePlan } from "@/app/api/generate-plan/route";
import { GET as getLocations } from "@/app/api/locations/route";
import { DEFAULT_PLACE, DEFAULT_PROFILE } from "@/lib/constants";
import { DEMO_FORECAST } from "@/lib/forecast";
import { limitRequest } from "@/lib/api";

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
  it("returns a clearly labeled offline example without calling either provider", async () => {
    const upstream = vi.fn();
    vi.stubGlobal("fetch", upstream);
    const response = await generatePlan(request(22.56, "demo"));
    expect(await response.json()).toMatchObject({ forecast: { status: "demo" }, plan: { source: "demo" } });
    expect(upstream).not.toHaveBeenCalled();
  });

  it("makes one structured AI request and only uses approved wording", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(DEMO_FORECAST.fetchedAt * 1000);
    vi.stubEnv("GROQ_API_KEY", "mock-key");
    let aiRequests = 0;
    const upstream = vi.fn(async (url: URL | string, options: RequestInit) => {
      if (String(url).includes("air-quality-api")) return Response.json(payload);
      aiRequests++;
      expect(url).toBe("https://api.groq.com/openai/v1/chat/completions");
      const input = JSON.parse(String(options.body));
      expect(input.response_format.json_schema.strict).toBe(true);
      expect(input.messages[1].content).not.toContain("Kolkata");
      const choices = Object.fromEntries(input.response_format.json_schema.schema.required.map((key: string) => [key, key === "focus" ? "budget" : 1]));
      return Response.json({ choices: [{ finish_reason: "stop", message: { content: JSON.stringify(choices) } }] });
    });
    vi.stubGlobal("fetch", upstream);
    const result = await (await generatePlan(request(22.57))).json();
    expect(aiRequests).toBe(1);
    expect(result.plan).toMatchObject({
      source: "ai", forecastStatus: "fresh",
      note: "Start with steps you can take using what you already have.",
    });
    expect(result.plan.actions[0].what).toBe("Choose a quieter indoor routine");
    expect(result.plan.actions[0].why).toContain("164");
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

  it("rejects excess body sizes, malformed JSON and cross-site requests", async () => {
    const oversized = new Request(planUrl, { method: "POST", headers, body: "a".repeat(4097) });
    const malformed = new Request(planUrl, { method: "POST", headers, body: "{" });
    const crossSite = new Request(planUrl, { method: "POST", headers: { ...headers, "sec-fetch-site": "cross-site" }, body: "{}" });
    expect((await generatePlan(oversized)).status).toBe(413);
    expect((await generatePlan(malformed)).status).toBe(400);
    expect((await generatePlan(crossSite)).status).toBe(403);
  });

  it("throttles repeated requests and provides a retry interval", () => {
    const input = request(22.56);
    expect(limitRequest(input, "test-plan", 1, 2)).toBeNull();
    const limited = limitRequest(input, "test-plan", 1, 2);
    expect(limited?.status).toBe(429);
    expect(limited?.headers.get("Retry-After")).toBeTruthy();
  });
});
