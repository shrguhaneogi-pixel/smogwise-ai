import type { Forecast, Period, Profile, Reading } from "./schemas";

export const AQI_CATEGORIES = [
  { max: 50, label: "Good", short: "Good", range: "0–50", color: "#a1d798", tone: "good" },
  { max: 100, label: "Moderate", short: "Moderate", range: "51–100", color: "#eed783", tone: "moderate" },
  { max: 150, label: "Unhealthy for sensitive groups", short: "Sensitive groups", range: "101–150", color: "#efbb82", tone: "sensitive" },
  { max: 200, label: "Unhealthy", short: "Unhealthy", range: "151–200", color: "#e99b88", tone: "unhealthy" },
  { max: 300, label: "Very unhealthy", short: "Very unhealthy", range: "201–300", color: "#d99ac5", tone: "very-unhealthy" },
  { max: Infinity, label: "Hazardous", short: "Hazardous", range: "301+", color: "#bd8693", tone: "hazardous" },
] as const;

export function aqiCategory(aqi: number | null) {
  return aqi === null ? undefined : AQI_CATEGORIES.find((category) => aqi <= category.max);
}

const dateFormatterCache = new Map<string, (time: number) => string>();
const hourFormatterCache = new Map<string, (time: number) => number>();
const hourLabelCache = new Map<string, Intl.DateTimeFormat>();
const MAX_CACHED_FORMATTERS = 64;

function cacheFormatter<T>(cache: Map<string, T>, key: string, formatter: T) {
  if (cache.size >= MAX_CACHED_FORMATTERS) {
    const oldest = cache.keys().next().value;
    if (oldest !== undefined) cache.delete(oldest);
  }
  cache.set(key, formatter);
}

export function localDateFormatter(timeZone: string) {
  let fn = dateFormatterCache.get(timeZone);
  if (!fn) {
    const formatter = new Intl.DateTimeFormat("en-GB", {
      timeZone, year: "numeric", month: "2-digit", day: "2-digit",
    });
    fn = (time: number) => {
      const parts = formatter.formatToParts(time * 1000);
      const value = (type: Intl.DateTimeFormatPartTypes) => parts.find((part) => part.type === type)?.value;
      return [value("year"), value("month"), value("day")].join("-");
    };
    cacheFormatter(dateFormatterCache, timeZone, fn);
  }
  return fn;
}

export function localDate(time: number, timeZone: string) {
  return localDateFormatter(timeZone)(time);
}

function localHourFormatter(timeZone: string) {
  let fn = hourFormatterCache.get(timeZone);
  if (!fn) {
    const formatter = new Intl.DateTimeFormat("en-GB", {
      timeZone, hour: "numeric", hourCycle: "h23",
    });
    fn = (time: number) => Number(formatter.format(time * 1000));
    cacheFormatter(hourFormatterCache, timeZone, fn);
  }
  return fn;
}

export function localHour(time: number, timeZone: string) {
  return localHourFormatter(timeZone)(time);
}

export function formatHour(time: number, timeZone: string, compact = false) {
  const key = `${timeZone}:${compact ? "compact" : "full"}`;
  let fmt = hourLabelCache.get(key);
  if (!fmt) {
    fmt = new Intl.DateTimeFormat("en-US", {
      timeZone, hour: "numeric", ...(compact ? {} : { minute: "2-digit" }), hour12: true,
    });
    cacheFormatter(hourLabelCache, key, fmt);
  }
  return fmt.format(time * 1000);
}

export function clockLabel(clock: string) {
  const [hour, minute] = clock.split(":").map(Number);
  return `${hour % 12 || 12}:${String(minute).padStart(2, "0")} ${hour >= 12 ? "PM" : "AM"}`;
}

export function periodForHour(hour: number): Period {
  if (hour < 12) return "morning";
  return hour < 17 ? "afternoon" : "evening";
}

export function readingAtClock(forecast: Forecast, clock: string, now: number) {
  if (forecast.status === "stale" || (forecast.status === "fresh" && forecast.localDate !== localDate(now, forecast.timezone))) return undefined;
  const [hour, minute] = clock.split(":").map(Number);
  const hourOf = localHourFormatter(forecast.timezone);
  return forecast.hours.find((reading) =>
    (forecast.status === "demo" || reading.time + (minute + 1) * 60 > now) &&
    hourOf(reading.time) === hour,
  );
}

export function lowerWindow(forecast: Forecast, now: number, peakLimit = Infinity) {
  if (forecast.status === "stale" || (forecast.status === "fresh" && forecast.localDate !== localDate(now, forecast.timezone))) return null;
  const hourOf = localHourFormatter(forecast.timezone);
  const upcoming = forecast.hours.filter(({ time }) => {
    if (forecast.status === "fresh" && time < now) return false;
    const hour = hourOf(time);
    return hour >= 6 && hour <= 21;
  });
  const values = upcoming.flatMap(({ aqi }) => aqi === null ? [] : [aqi]);
  if (values.length < 2 || Math.min(...values) === Math.max(...values)) return null;

  let best: { start: number; end: number; average: number; peak: number } | null = null;
  for (const [index, first] of upcoming.entries()) {
    const second = upcoming[index + 1];
    if (!second || second.time - first.time !== 3600 || first.aqi === null || second.aqi === null) continue;
    const peak = Math.max(first.aqi, second.aqi);
    if (peak >= peakLimit) continue;
    const average = (first.aqi + second.aqi) / 2;
    if (!best || average < best.average) {
      best = { start: first.time, end: second.time + 3600, average, peak };
    }
  }
  if (best && best.average < Math.max(...values)) return best;
  return null;
}

export function windowLabel(window: { start: number; end: number }, timeZone: string) {
  return `${formatHour(window.start, timeZone, true)}–${formatHour(window.end, timeZone, true)}`;
}

export function ventilationTiming(window: { start: number; end: number }, timeZone: string) {
  return `${windowLabel(window, timeZone)} · recheck first`;
}

export const untimedVentilation = "Before opening windows";

export function ventilationThreshold(profile: Pick<Profile, "children" | "olderAdults">) {
  return profile.children || profile.olderAdults ? 101 : 151;
}

export function ventilationWindow(forecast: Forecast, profile: Profile, now: number) {
  return lowerWindow(forecast, now, ventilationThreshold(profile));
}

export const DEMO_FORECAST: Forecast = (() => {
  const start = Date.parse("2026-01-15T00:00:00+05:30") / 1000;
  const values = [190, 192, 194, 196, 198, 199, 200, 192, 185, 178, 171, 164, 157, 150, 145, 142, 140, 145, 152, 160, 168, 176, 184, 188];
  const hours: Reading[] = values.map((aqi, hour) => ({
    time: start + hour * 3600, aqi, pm25: Math.round(aqi * 0.53), pm10: Math.round(aqi * 0.8),
  }));
  return {
    status: "demo", timezone: "Asia/Kolkata", localDate: "2026-01-15",
    fetchedAt: hours[9].time, current: hours[9], hours,
  };
})();
