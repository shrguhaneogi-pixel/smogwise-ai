import { z } from "zod";
import { readUpstreamJson } from "./api";
import { localDate, localDateFormatter } from "./forecast";
import { placeSchema, type Forecast, type Reading } from "./schemas";

const timestamp = z.number().int().positive();
const concentration = z.number().nonnegative().max(10000).nullable();
const aqi = z.number().int().nonnegative().max(3000).nullable();
const payloadSchema = z.object({
  timezone: z.string().max(80),
  current: z.object({
    time: timestamp,
    us_aqi: aqi.optional(),
    pm2_5: concentration.optional(),
    pm10: concentration.optional(),
  }).optional(),
  hourly: z.object({
    time: z.array(timestamp).min(1).max(120),
    us_aqi: z.array(aqi).max(120).optional(),
    pm2_5: z.array(concentration).max(120).optional(),
    pm10: z.array(concentration).max(120).optional(),
  }),
});

type Coordinates = { latitude: number; longitude: number };
const FRESH_SECONDS = 600;
const STALE_SECONDS = 3600;
const cache = new Map<string, Forecast>();
const pending = new Map<string, Promise<Forecast>>();

export function normalizeForecast(input: unknown, now: number): Forecast {
  const { current, hourly, timezone } = payloadSchema.parse(input);
  const dateOf = localDateFormatter(timezone);
  const day = dateOf(now);
  for (const column of [hourly.us_aqi, hourly.pm2_5, hourly.pm10]) {
    if (column && column.length !== hourly.time.length) throw new Error("Forecast columns do not align");
  }
  const hours = hourly.time.map((time, index): Reading => ({
    time, aqi: hourly.us_aqi?.[index] ?? null,
    pm25: hourly.pm2_5?.[index] ?? null, pm10: hourly.pm10?.[index] ?? null,
  })).filter(({ time }) => dateOf(time) === day).sort((a, b) => a.time - b.time);

  if (!hours.length || hours.length > 26 || new Set(hours.map(({ time }) => time)).size !== hours.length) {
    throw new Error("Forecast has no usable current-day timeline");
  }

  const currentHour = hours.find(({ time }) => time <= now && time + 3600 > now) ?? null;
  if (!currentHour) throw new Error("Forecast does not cover the current hour");
  const estimate = current && current.time <= now + 300 && current.time >= now - 3600 && dateOf(current.time) === day &&
    (current.us_aqi != null || current.pm2_5 != null || current.pm10 != null) ? {
    time: current.time, aqi: current.us_aqi ?? null, pm25: current.pm2_5 ?? null, pm10: current.pm10 ?? null,
  } : currentHour;

  return { status: "fresh", timezone, localDate: day, fetchedAt: now, current: estimate, hours };
}

async function fetchForecast({ latitude, longitude }: Coordinates) {
  const url = new URL("https://air-quality-api.open-meteo.com/v1/air-quality");
  url.search = new URLSearchParams({
    latitude: String(latitude), longitude: String(longitude),
    current: "us_aqi,pm2_5,pm10", hourly: "us_aqi,pm2_5,pm10",
    timezone: "auto", timeformat: "unixtime", forecast_days: "2",
  }).toString();
  const response = await fetch(url, { cache: "no-store", redirect: "error", signal: AbortSignal.timeout(5500) });
  if (!response.ok) throw new Error("Forecast provider unavailable");
  return normalizeForecast(await readUpstreamJson(response), Math.floor(Date.now() / 1000));
}

export async function getForecast(coordinates: Coordinates): Promise<Forecast> {
  const rounded = {
    latitude: Number(coordinates.latitude.toFixed(2)),
    longitude: Number(coordinates.longitude.toFixed(2)),
  };
  const key = `${rounded.latitude},${rounded.longitude}`;
  const now = Math.floor(Date.now() / 1000);
  const cached = cache.get(key);
  const sameDay = cached && cached.localDate === localDate(now, cached.timezone);
  if (sameDay && now - cached.fetchedAt < FRESH_SECONDS &&
      cached.hours.some(({ time }) => time <= now && time + 3600 > now) &&
      (!cached.current || cached.current.time >= now - 3600)) return cached;

  let request = pending.get(key);
  if (!request) {
    request = fetchForecast(rounded).then((forecast) => {
      cache.delete(key);
      cache.set(key, forecast);
      if (cache.size > 128) {
        const oldest = cache.keys().next().value;
        if (oldest !== undefined) cache.delete(oldest);
      }
      return forecast;
    }).finally(() => pending.delete(key));
    pending.set(key, request);
  }

  try {
    return await request;
  } catch {
    const failedAt = Math.floor(Date.now() / 1000);
    if (cached && cached.localDate === localDate(failedAt, cached.timezone) && failedAt - cached.fetchedAt < STALE_SECONDS) {
      return { ...cached, status: "stale" };
    }
    throw new Error("No forecast available");
  }
}

const geocodeSchema = z.object({
  results: z.array(z.object({
    id: z.number(),
    name: z.string(),
    admin1: z.string().optional(),
    country: z.string().optional(),
    latitude: z.number(),
    longitude: z.number(),
  })).max(8).optional(),
});

export async function searchPlaces(query: string) {
  const url = new URL("https://geocoding-api.open-meteo.com/v1/search");
  url.search = new URLSearchParams({ name: query, count: "8", language: "en", format: "json" }).toString();
  const response = await fetch(url, {
    next: { revalidate: 86400 }, redirect: "error", signal: AbortSignal.timeout(5000),
  });
  if (!response.ok) throw new Error("Location search unavailable");
  const { results = [] } = geocodeSchema.parse(await readUpstreamJson(response));
  return results.flatMap((result) => {
    const place = placeSchema.safeParse({
      id: result.id, name: result.name, region: result.admin1, country: result.country,
      latitude: result.latitude, longitude: result.longitude,
    });
    return place.success ? [place.data] : [];
  });
}
