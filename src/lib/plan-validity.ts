import { aqiCategory, localDate, readingAtClock, untimedVentilation, ventilationThreshold, ventilationTiming } from "./forecast";
import type { Forecast, Plan, Profile } from "./schemas";

export function planDateExpired(plan: Plan, forecast: Forecast | null, now: number) {
  return !!(forecast && plan.source !== "demo" && plan.localDate && plan.localDate !== localDate(now, forecast.timezone));
}

export function forecastChanged(
  plan: Plan,
  profile: Profile,
  before: Forecast | null,
  after: Forecast | null,
  now: number,
) {
  if (before?.status !== after?.status) return true;
  if (before?.status !== "fresh" || after?.status !== "fresh") return false;
  if (before.localDate !== after.localDate || before.timezone !== after.timezone) return true;

  const category = (aqi?: number | null) => aqiCategory(aqi ?? null)?.tone;
  if (category(before.current?.aqi) !== category(after.current?.aqi)) return true;

  const times = [
    ...(profile.activity === "none" ? [] : [profile.activityTime]),
    ...(profile.commute === "home" ? [] : [profile.commuteTime]),
  ];
  if (times.some((clock) => category(readingAtClock(before, clock, now)?.aqi) !==
      category(readingAtClock(after, clock, now)?.aqi))) return true;

  const citedTiming = plan.actions.find(({ id }) => id === "ventilation")?.when;
  if (!citedTiming || citedTiming === untimedVentilation) return false;
  const citedHour = before.hours.find(({ time }) =>
    ventilationTiming({ start: time, end: time + 7200 }, before.timezone) === citedTiming);
  if (!citedHour) return true;

  const threshold = ventilationThreshold(profile);
  return [citedHour.time, citedHour.time + 3600].some((time) => {
    if (time + 3600 <= now) return false;
    const aqi = after.hours.find((reading) => reading.time === time)?.aqi;
    return aqi == null || aqi >= threshold;
  });
}
