import { describe, expect, it } from "vitest";
import { normalizeForecast } from "@/lib/air-quality";
import { aqiCategory, DEMO_FORECAST, localDate, lowerWindow, readingAtClock, windowLabel } from "@/lib/forecast";

const { fetchedAt, timezone, hours } = DEMO_FORECAST;

describe("US AQI categories", () => {
  it.each([
    [0, "good"], [50, "good"], [51, "moderate"], [100, "moderate"],
    [101, "sensitive"], [150, "sensitive"], [151, "unhealthy"], [200, "unhealthy"],
    [201, "very-unhealthy"], [300, "very-unhealthy"], [301, "hazardous"],
    [502, "hazardous"], [null, undefined],
  ])("classifies %s as %s", (value, expected) => expect(aqiCategory(value)?.tone).toBe(expected));
});

describe("modeled forecast", () => {
  const payload = {
    timezone,
    current: { time: fetchedAt, us_aqi: 178, pm2_5: 94, pm10: 142 },
    hourly: { time: hours.map(({ time }) => time), us_aqi: hours.map(({ aqi }) => aqi) },
  };

  it("preserves provider readings, missing particle values and city-local dates", () => {
    const result = normalizeForecast(payload, fetchedAt);
    expect(result.current).toEqual({ time: fetchedAt, aqi: 178, pm25: 94, pm10: 142 });
    expect(result.hours[0].pm25).toBeNull();
    expect(localDate(hours[0].time, timezone)).toBe("2026-01-15");
    expect(localDate(hours[0].time, "UTC")).toBe("2026-01-14");
  });

  it("falls back to the modeled current hour if the current object is outdated", () => {
    const result = normalizeForecast({ ...payload, current: { time: fetchedAt - 7200, us_aqi: 700 } }, fetchedAt);
    expect(result.current?.aqi).toBe(178);
  });

  it("uses the hourly snapshot, with its timestamp, when the provider current snapshot is empty", () => {
    const result = normalizeForecast({
      ...payload, current: { time: fetchedAt + 900, us_aqi: null, pm2_5: null, pm10: null },
    }, fetchedAt + 900);
    expect(result.current).toEqual({ time: fetchedAt, aqi: 178, pm25: null, pm10: null });
  });

  it("rejects invalid alignment, timezone and old day data", () => {
    expect(() => normalizeForecast({ ...payload, hourly: { ...payload.hourly, pm10: [88] } }, fetchedAt)).toThrow();
    expect(() => normalizeForecast({ ...payload, timezone: "Invalid/Zone" }, fetchedAt)).toThrow();
    expect(() => normalizeForecast(payload, fetchedAt + 86400)).toThrow();
  });

  it("suggests a relative dip with an AQI peak, even when the dip is unhealthy", () => {
    const window = lowerWindow(DEMO_FORECAST, fetchedAt);
    expect(window).toMatchObject({ peak: 142 });
    expect(windowLabel(window!, timezone)).toBe("3 PM–5 PM");
  });

  it("does not recommend windows with stale, elapsed, flat or insufficient data", () => {
    expect(lowerWindow({ ...DEMO_FORECAST, status: "stale" }, fetchedAt)).toBeNull();
    expect(lowerWindow({ ...DEMO_FORECAST, status: "fresh" }, fetchedAt + 86400)).toBeNull();
    expect(lowerWindow({ ...DEMO_FORECAST, hours: hours.map((hour) => ({ ...hour, aqi: 151 })) }, fetchedAt)).toBeNull();
    expect(lowerWindow({ ...DEMO_FORECAST, hours: hours.slice(7, 8) }, fetchedAt)).toBeNull();
    expect(readingAtClock({ ...DEMO_FORECAST, status: "fresh" }, "07:00", fetchedAt)).toBeUndefined();
  });

  it("matches the scheduled minute and uses complete future hours for ventilation windows", () => {
    const forecast = { ...DEMO_FORECAST, status: "fresh" } as const;
    expect(readingAtClock(forecast, "09:15", fetchedAt + 15 * 60)?.time).toBe(fetchedAt);
    expect(readingAtClock(forecast, "09:15", fetchedAt + 16 * 60)).toBeUndefined();
    expect(readingAtClock(forecast, "09:45", fetchedAt + 16 * 60)?.time).toBe(fetchedAt);
    const readings = hours.slice(9, 13).map((reading, index) => ({ ...reading, aqi: 40 + index * 20 }));
    expect(lowerWindow({ ...forecast, hours: readings }, fetchedAt + 1800)?.start).toBe(fetchedAt + 3600);
  });
});
