import { describe, expect, it } from "vitest";
import { DEFAULT_PROFILE } from "@/lib/constants";
import { DEMO_FORECAST } from "@/lib/forecast";
import { forecastChanged, planDateExpired } from "@/lib/plan-validity";
import { buildPlan, selectActions } from "@/lib/recommendation-engine";

const { fetchedAt: now } = DEMO_FORECAST;
const live = { ...DEMO_FORECAST, status: "fresh" } as const;
const profile = { ...DEFAULT_PROFILE, activityTime: "11:15" };
const plan = buildPlan(selectActions(profile, live, now), live);

describe("daily plan validity", () => {
  it("expires live guidance on the city-local day boundary and preserves the example", () => {
    const midnight = Date.parse("2026-01-16T00:00:00+05:30") / 1000;
    expect(planDateExpired(plan, live, midnight - 1)).toBe(false);
    expect(planDateExpired(plan, live, midnight)).toBe(true);
    expect(planDateExpired({ ...plan, source: "demo" }, live, midnight)).toBe(false);
  });

  it("compares severity near the scheduled activity while ignoring changes in elapsed hours and within a category", () => {
    const revised = {
      ...live,
      current: { ...live.current!, aqi: 199 },
      hours: live.hours.map((reading, hour) => hour === 7 || hour === 11 ? { ...reading, aqi: 200 } : reading),
    };
    expect(forecastChanged(plan, profile, live, revised, now)).toBe(false);
    const deteriorated = { ...revised, hours: revised.hours.map((reading, hour) => hour === 11 ? { ...reading, aqi: 201 } : reading) };
    expect(forecastChanged(plan, profile, live, deteriorated, now)).toBe(true);
    expect(forecastChanged(plan, profile, live, deteriorated, now + 3 * 3600)).toBe(false);
    expect(forecastChanged(plan, profile, live, { ...live, current: { ...live.current!, aqi: 201 } }, now)).toBe(true);
    expect(forecastChanged(plan, profile, live, null, now)).toBe(true);
  });

  it("invalidates the cited ventilation window if a still-relevant hour crosses the household cutoff", () => {
    const before = { ...live, hours: live.hours.map((reading) => ({ ...reading, aqi: (reading.aqi ?? 150) - 50 })) };
    const planned = buildPlan(selectActions(profile, before, now), before);
    expect(planned.actions.find(({ id }) => id === "ventilation")?.when).toBe("3 PM–5 PM · recheck first");
    const revised = (aqi: number) => ({ ...before, hours: before.hours.map((reading, hour) => hour === 15 ? { ...reading, aqi } : reading) });
    expect(forecastChanged(planned, profile, before, revised(99), now)).toBe(false);
    expect(forecastChanged(planned, profile, before, revised(101), now)).toBe(true);
    expect(forecastChanged(planned, profile, before, { ...before, hours: before.hours.map((reading, hour) => hour === 16 ? { ...reading, aqi: 101 } : reading) }, now)).toBe(true);
    expect(forecastChanged(planned, profile, before, { ...before, hours: before.hours.map((reading, hour) => hour === 15 ? { ...reading, aqi: null } : reading) }, now)).toBe(true);
    expect(forecastChanged(planned, profile, before, revised(101), now + 7 * 3600)).toBe(false);
  });

  it("invalidates on large intra-category spikes at 201+, status/timezone changes, and commute shifts", () => {
    const severe = { ...live, current: { ...live.current!, aqi: 305 } };
    expect(forecastChanged(plan, profile, severe, { ...severe, current: { ...severe.current!, aqi: 330 } }, now)).toBe(false);
    expect(forecastChanged(plan, profile, severe, { ...severe, current: { ...severe.current!, aqi: 355 } }, now)).toBe(true);
    expect(forecastChanged(plan, profile, live, { ...live, status: "stale" }, now)).toBe(true);
    expect(forecastChanged(plan, profile, live, { ...live, timezone: "UTC" }, now)).toBe(true);
    expect(forecastChanged(plan, profile, live, { ...live, hours: live.hours.map((r, h) => h === 9 ? { ...r, aqi: 210 } : r) }, now)).toBe(true);
    const severeHour = { ...live, current: { ...live.current!, aqi: 250 }, hours: live.hours.map((r, h) => h === 11 ? { ...r, aqi: 250 } : r) };
    expect(forecastChanged(plan, profile, severeHour, { ...severeHour, hours: severeHour.hours.map((r, h) => h === 11 ? { ...r, aqi: 280 } : r) }, now)).toBe(false);
    expect(forecastChanged(plan, profile, severeHour, { ...severeHour, hours: severeHour.hours.map((r, h) => h === 11 ? { ...r, aqi: 300 } : r) }, now)).toBe(true);
    expect(forecastChanged(plan, { ...profile, activity: "none", commute: "home" }, live, { ...live, hours: live.hours.map((r, h) => h === 9 ? { ...r, aqi: 210 } : r) }, now)).toBe(false);
    expect(planDateExpired(plan, null, now)).toBe(false);
    expect(planDateExpired({ ...plan, localDate: null }, live, now)).toBe(false);
  });
});
