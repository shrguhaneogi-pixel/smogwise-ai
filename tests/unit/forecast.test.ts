import { describe, expect, it } from "vitest";
import { normalizeForecast } from "@/lib/air-quality";
import { aqiCategory, DEMO_FORECAST, localDate, lowerWindow, readingAtClock, ventilationWindow, windowLabel } from "@/lib/forecast";
import { DEFAULT_PROFILE } from "@/lib/constants";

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

  it("rounds floating-point us_aqi readings and preserves currentHour.aqi when current.us_aqi is null", () => {
    const floatPayload = {
      timezone,
      current: { time: fetchedAt, us_aqi: 177.6, pm2_5: 94.2, pm10: null },
      hourly: {
        time: hours.map(({ time }) => time),
        us_aqi: hours.map(({ aqi }) => (aqi === null ? null : aqi + 0.4)),
      },
    };
    const rounded = normalizeForecast(floatPayload, fetchedAt);
    expect(rounded.current?.aqi).toBe(178);
    expect(rounded.hours[9].aqi).toBe(178);

    const partialCurrent = normalizeForecast({
      ...payload,
      current: { time: fetchedAt, us_aqi: null, pm2_5: 54.6, pm10: null },
    }, fetchedAt);
    expect(partialCurrent.current).toEqual({ time: fetchedAt, aqi: 178, pm25: 54.6, pm10: null });

    const nullCurrent = normalizeForecast({ ...payload, current: null }, fetchedAt);
    expect(nullCurrent.current?.aqi).toBe(178);
  });

  it("keeps different-timestamp snapshots separate when the current sample is partial", () => {
    const hourly = {
      time: payload.hourly.time,
      us_aqi: hours.map(() => 310),
      pm2_5: hours.map(() => 175),
      pm10: hours.map(() => 205),
    };
    const time = fetchedAt - 15 * 60;
    const partial = normalizeForecast({ ...payload, hourly, current: { time, pm2_5: 12 } }, fetchedAt + 300);
    expect(partial.current).toEqual({ time: fetchedAt, aqi: 310, pm25: 175, pm10: 205 });

    const missingParticle = normalizeForecast({ ...payload, hourly, current: { time, us_aqi: 60, pm2_5: 12 } }, fetchedAt + 300);
    expect(missingParticle.current).toEqual({ time, aqi: 60, pm25: 12, pm10: null });
  });

  it("handles 23-hour and 25-hour DST days and rejects >26 hours or duplicate timestamps", () => {
    const springStart = Date.parse("2026-03-08T00:00:00-05:00") / 1000;
    const springHours = Array.from({ length: 23 }, (_, i) => springStart + i * 3600);
    const spring = normalizeForecast({
      timezone: "America/New_York",
      hourly: { time: springHours, us_aqi: springHours.map(() => 65) },
    }, springStart + 10 * 3600);
    expect(spring.hours).toHaveLength(23);
    expect(spring.localDate).toBe("2026-03-08");

    const fallStart = Date.parse("2026-11-01T00:00:00-04:00") / 1000;
    const fallHours = Array.from({ length: 25 }, (_, i) => fallStart + i * 3600);
    const fall = normalizeForecast({
      timezone: "America/New_York",
      hourly: { time: fallHours, us_aqi: fallHours.map((_, i) => 50 + i) },
    }, fallStart + 10 * 3600);
    expect(fall.hours).toHaveLength(25);
    expect(fall.localDate).toBe("2026-11-01");

    expect(() => normalizeForecast({
      timezone: "America/New_York",
      hourly: { time: [...fallHours, fallStart + 1800, fallStart + 5400], us_aqi: Array(27).fill(50) },
    }, fallStart + 10 * 3600)).toThrow();

    expect(() => normalizeForecast({
      ...payload,
      hourly: { time: [fetchedAt, fetchedAt], us_aqi: [100, 100] },
    }, fetchedAt)).toThrow();
  });

  it("rejects invalid alignment, timezone, out-of-range AQI and old day data", () => {
    expect(() => normalizeForecast({ ...payload, hourly: { ...payload.hourly, pm10: [88] } }, fetchedAt)).toThrow();
    expect(() => normalizeForecast({ ...payload, timezone: "Invalid/Zone" }, fetchedAt)).toThrow();
    expect(() => normalizeForecast({ ...payload, current: { time: fetchedAt, us_aqi: -1 } }, fetchedAt)).toThrow();
    expect(() => normalizeForecast({ ...payload, current: { time: fetchedAt, us_aqi: 3001 } }, fetchedAt)).toThrow();
    expect(() => normalizeForecast(payload, fetchedAt + 86400)).toThrow();
  });

  it("suggests a relative dip with an AQI peak, even when the dip is unhealthy", () => {
    const window = lowerWindow(DEMO_FORECAST, fetchedAt);
    expect(window).toMatchObject({ peak: 142 });
    expect(windowLabel(window!, timezone)).toBe("3 PM–5 PM");
  });

  it("finds an eligible ventilation window when the chart's lowest average pair has a high peak", () => {
    const forecast = {
      ...DEMO_FORECAST,
      hours: hours.slice(10, 14).map((reading, index) => ({ ...reading, aqi: [20, 111, 98, 100][index] })),
    };
    expect(lowerWindow(forecast, fetchedAt)).toMatchObject({ start: hours[10].time, peak: 111 });
    expect(ventilationWindow(forecast, DEFAULT_PROFILE, fetchedAt)).toMatchObject({ start: hours[12].time, peak: 100 });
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
