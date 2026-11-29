import guidance from "@/data/guidance.json";
import { aqiCategory, clockLabel, formatHour, localHour, lowerWindow, periodForHour, readingAtClock, windowLabel } from "./forecast";
import type { Action, Forecast, Period, Plan, Profile } from "./schemas";

type Rule = keyof typeof guidance;
type Guidance = Pick<Action, "kind" | "source" | "why" | "impact"> & { what: string[] };
const catalog = guidance as Record<Rule, Guidance>;
export type Candidate = Omit<Action, "what"> & { variants: string[] };

function candidate(id: Rule, period: Period, when: string, context?: string): Candidate {
  const { what, why, ...impact } = catalog[id];
  return { id, period, when, ...impact, variants: what, why: context ? `${context} ${why}` : why };
}

function forecastContext(forecast: Forecast | null, clock: string, now: number) {
  const estimate = forecast ? readingAtClock(forecast, clock, now)?.aqi : null;
  const aqi = estimate ?? null;
  const severity = aqiCategory(aqi);
  const text = severity ? `Modeled US AQI near ${clockLabel(clock)} is ${aqi} (${severity.label.toLowerCase()}).` : undefined;
  return { aqi, text };
}

export function selectActions(profile: Profile, forecast: Forecast | null, now: number): Candidate[] {
  const sensitive = profile.children || profile.olderAdults;
  const threshold = sensitive ? 101 : 151;
  const actions: Candidate[] = [];

  if (profile.activity !== "none") {
    const { aqi, text } = forecastContext(forecast, profile.activityTime, now);
    const activityPeriod = periodForHour(Number(profile.activityTime.slice(0, 2)));
    const activityWhen = clockLabel(profile.activityTime);
    const restricted = aqi !== null && aqi >= threshold;
    const lightActivity = profile.activity === "errands" || profile.activity === "walking";
    actions.push(candidate(restricted ? (lightActivity ? "shorten-activity" : "indoor-movement") : "check-outdoors", activityPeriod, activityWhen, text));
  }

  if (profile.commute !== "home") {
    const commutePeriod = periodForHour(Number(profile.commuteTime.slice(0, 2)));
    const commuteWhen = clockLabel(profile.commuteTime);
    if (profile.commute === "car" || profile.commute === "motorbike") {
      actions.push(candidate("drive-less", commutePeriod, commuteWhen));
    } else if (profile.commute === "transit") {
      actions.push(candidate("transit", commutePeriod, commuteWhen));
    } else {
      const { aqi, text } = forecastContext(forecast, profile.commuteTime, now);
      actions.push(candidate(aqi !== null && aqi >= threshold ? "active-commute-pollution" : "active-commute", commutePeriod, commuteWhen, text));
    }
  } else {
    actions.push(candidate("combine-errands", "afternoon", "Before your next trip"));
  }

  if (!actions.some(({ period }) => period === "morning")) {
    actions.push(candidate("check-outdoors", "morning", "Before going outside"));
  }

  actions.push(candidate(profile.exhaustFan ? "cooking-exhaust" : "cooking-low-smoke", "afternoon", "While cooking"));
  const window = forecast && lowerWindow(forecast, now);
  if (forecast && window && window.peak < threshold) {
    actions.push(candidate("ventilation", periodForHour(localHour(window.start, forecast.timezone)), `${windowLabel(window, forecast.timezone)} · recheck first`,
    `The model shows a relative dip from ${formatHour(window.start, forecast.timezone, true)}. Use local conditions and advisories to decide whether to open windows.`));
  } else {
    actions.push(candidate("ventilation", "evening", "Before opening windows"));
  }

  if (profile.purifier) {
    actions.push(candidate("purifier", "evening", "When the household is indoors"));
  } else if (profile.budget === "flexible") {
    actions.push(candidate("filtration-option", "evening", "If considering a purchase"));
  } else if (!actions.some(({ period }) => period === "evening")) {
    actions.push(candidate("cooking-low-smoke", "evening", "At dinner"));
  }

  return actions.filter((action, index) => actions.findIndex(({ id, period }) => id === action.id && period === action.period) === index);
}

export const PLAN_NOTES = {
  routine: "Use these steps around your usual routine and check local advisories before heading out.",
  household: "Plan outdoor time together and start at home with the indoor steps that fit your household.",
  budget: "Start with steps you can take using what you already have.",
  commute: "Plan your commute first, then fit the indoor air steps around the rest of your day.",
} as const;
export type PlanFocus = keyof typeof PLAN_NOTES;

export function buildPlan(
  actions: Candidate[],
  forecast: Forecast | null,
  personalization?: { choices: number[]; focus: PlanFocus },
): Plan {
  return {
    source: forecast?.status === "demo" ? "demo" : personalization ? "ai" : "rules",
    forecastStatus: forecast?.status ?? "unavailable",
    localDate: forecast?.localDate ?? null,
    note: PLAN_NOTES[personalization?.focus ?? "routine"],
    actions: actions.map(({ variants, ...action }, index) => ({
      ...action,
      what: variants[personalization?.choices[index] ?? 0] ?? variants[0],
    })),
  };
}
