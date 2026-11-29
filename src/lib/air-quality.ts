import { z } from "zod";
import { readUpstreamJson } from "./api";
import { localDate, localDateFormatter } from "./forecast";
import { concentrationSchema, placeSchema, timestampSchema, timezoneSchema, type Forecast, type Reading } from "./schemas";

const upstreamAqi = z.number().finite().min(0).max(3000).nullable();
const payloadSchema = z.object({
  timezone: timezoneSchema,
  current: z.object({
    time: timestampSchema,
    us_aqi: upstreamAqi.nullish(),
    pm2_5: concentrationSchema.nullish(),
    pm10: concentrationSchema.nullish(),
  }).nullish(),
  hourly: z.object({
    time: z.array(timestampSchema).min(1).max(120),
    us_aqi: z.array(upstreamAqi).max(120).nullish(),
    pm2_5: z.array(concentrationSchema).max(120).nullish(),
    pm10: z.array(concentrationSchema).max(120).nullish(),
  }),
});

type Coordinates = { latitude: number; longitude: number };
const FRESH_SECONDS = 600;
const STALE_SECONDS = 3600;
const cache = new Map<string, Forecast>();
const pending = new Map<string, Promise<Forecast>>();

export function resetForecastCache() {
  cache.clear();
  pending.clear();
}

function roundAqi(value: number | null | undefined) {
  return value == null ? null : Math.round(value);
}

export function normalizeForecast(input: unknown, now: number): Forecast {
  const { current, hourly, timezone } = payloadSchema.parse(input);
  const dateOf = localDateFormatter(timezone);
  const day = dateOf(now);
  for (const column of [hourly.us_aqi, hourly.pm2_5, hourly.pm10]) {
    if (column && column.length !== hourly.time.length) throw new Error("Forecast columns do not align");
  }

  const hours: Reading[] = [];
  for (let index = 0; index < hourly.time.length; index += 1) {
    const time = hourly.time[index];
    if (dateOf(time) !== day) continue;
    hours.push({
      time,
      aqi: roundAqi(hourly.us_aqi?.[index]),
      pm25: hourly.pm2_5?.[index] ?? null,
      pm10: hourly.pm10?.[index] ?? null,
    });
  }
  hours.sort((a, b) => a.time - b.time);

  if (!hours.length || hours.length > 26) {
    throw new Error("Forecast has no usable current-day timeline");
  }
  for (let index = 1; index < hours.length; index += 1) {
    if (hours[index].time === hours[index - 1].time) throw new Error("Forecast contains duplicate timestamps");
  }

  const currentHour = hours.find(({ time }) => time <= now && time + 3600 > now) ?? null;
  if (!currentHour) throw new Error("Forecast does not cover the current hour");
  const hasCurrentValues = current && current.time <= now + 300 && current.time >= now - 3600 && dateOf(current.time) === day &&
    (current.us_aqi != null || current.pm2_5 != null || current.pm10 != null);
  let estimate = currentHour;
  if (hasCurrentValues) {
    // Only complete a sample from readings with the same timestamp.
    const sameTime = current.time === currentHour.time;
    if (sameTime || current.us_aqi != null || currentHour.aqi === null) {
      estimate = {
        time: current.time,
        aqi: roundAqi(current.us_aqi) ?? (sameTime ? currentHour.aqi : null),
        pm25: current.pm2_5 ?? (sameTime ? currentHour.pm25 : null),
        pm10: current.pm10 ?? (sameTime ? currentHour.pm10 : null),
      };
    }
  }

  return { status: "fresh", timezone, localDate: day, fetchedAt: now, current: estimate, hours };
}

async function fetchForecast({ latitude, longitude }: Coordinates) {
  const url = new URL("https://air-quality-api.open-meteo.com/v1/air-quality");
  url.search = new URLSearchParams({
    latitude: String(latitude), longitude: String(longitude),
    current: "us_aqi,pm2_5,pm10", hourly: "us_aqi,pm2_5,pm10",
    timezone: "auto", timeformat: "unixtime", forecast_days: "2",
  }).toString();
  const response = await fetch(url, { cache: "no-store", redirect: "error", signal: AbortSignal.timeout(7500) });
  if (!response.ok) throw new Error(`Forecast provider returned HTTP ${response.status}`);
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
      (!cached.current || cached.current.time >= now - 3600)) {
    cache.delete(key);
    cache.set(key, cached);
    return cached;
  }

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
  } catch (error) {
    const failedAt = Math.floor(Date.now() / 1000);
    if (cached && cached.localDate === localDate(failedAt, cached.timezone) && failedAt - cached.fetchedAt < STALE_SECONDS) {
      return { ...cached, status: "stale" };
    }
    console.warn("[smogwise:forecast]", error instanceof Error ? error.name : "Error");
    throw new Error("No forecast available");
  }
}

const geocodeSchema = z.object({
  results: z.array(z.unknown()).max(8).nullish(),
});
const geocodeItemSchema = z.object({
  id: z.number(),
  name: z.string(),
  admin1: z.string().nullish(),
  country: z.string().nullish(),
  latitude: z.number(),
  longitude: z.number(),
});

export async function searchPlaces(query: string) {
  const canonical = query.trim().replace(/\s+/g, " ").toLowerCase();
  const url = new URL("https://geocoding-api.open-meteo.com/v1/search");
  url.search = new URLSearchParams({ name: canonical, count: "8", language: "en", format: "json" }).toString();
  const response = await fetch(url, {
    next: { revalidate: 86400 }, redirect: "error", signal: AbortSignal.timeout(5000),
  });
  if (!response.ok) throw new Error(`Location search returned HTTP ${response.status}`);
  const { results } = geocodeSchema.parse(await readUpstreamJson(response));
  return (results ?? []).flatMap((raw) => {
    const item = geocodeItemSchema.safeParse(raw);
    if (!item.success) return [];
    const region = item.data.admin1?.trim() || undefined;
    const country = item.data.country?.trim() || undefined;
    const place = placeSchema.safeParse({
      id: item.data.id,
      name: item.data.name,
      region,
      country,
      latitude: item.data.latitude,
      longitude: item.data.longitude,
    });
    return place.success ? [place.data] : [];
  });
}
