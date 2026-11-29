import guidance from "@/data/guidance.json";
import { aqiCategory, clockLabel, formatHour, localHour, periodForHour, readingAtClock, untimedVentilation, ventilationTiming, ventilationWindow } from "./forecast";
import { planSchema, type Action, type Forecast, type Period, type Plan, type Profile } from "./schemas";

type Rule = keyof typeof guidance;
type Guidance = Pick<Action, "kind" | "source" | "why" | "impact" | "what">;
const catalog = guidance as Record<Rule, Guidance>;
export type Candidate = Action & { required: boolean };

function candidate(id: Rule, period: Period, when: string, context?: string, required = false): Candidate {
  const rule = catalog[id];
  return { ...rule, id, period, when, required, why: context ? `${context} ${rule.why}` : rule.why };
}

export function commuteChoices(commute: Candidate, budget: Profile["budget"]): Record<string, Candidate> {
  const budgetCheck = budget === "no-spend" ? " Consider it only if it adds no cost." : " Check the total cost before switching.";
  return {
    keep_current_commute: commute,
    conditional_transit: candidate("conditional_transit", commute.period, commute.when,
      `A workable route could replace your usual private trip.${budgetCheck}`),
    conditional_carpool: candidate("conditional_carpool", commute.period, commute.when,
      `An existing ride that suits your schedule could replace your usual private trip.${budgetCheck}`),
  };
}

function forecastContext(forecast: Forecast | null, clock: string, now: number) {
  const estimate = forecast ? readingAtClock(forecast, clock, now)?.aqi : null;
  const aqi = estimate ?? null;
  const severity = aqiCategory(aqi);
  const basis = forecast?.status === "demo" ? "Illustrative" : "Modeled";
  const text = severity ? `${basis} US AQI near ${clockLabel(clock)} is ${aqi} (${severity.label.toLowerCase()}).` : undefined;
  return { aqi, text };
}

function outdoorPrecaution(aqi: number | null, sensitive: boolean): Rule | undefined {
  if (aqi === null) return;
  if (aqi >= 301) return sensitive ? "hazardous-sensitive" : "indoor-movement";
  if (aqi >= 201) return sensitive ? "indoor-movement" : "avoid-prolonged";
  if (aqi >= 151) return sensitive ? "avoid-prolonged" : "reduce-prolonged";
  if (aqi >= 101 && sensitive) return "shorten-activity";
}

export function selectActions(profile: Profile, forecast: Forecast | null, now: number): Candidate[] {
  const sensitive = profile.children || profile.olderAdults;
  const actions: Candidate[] = [];

  if (profile.activity !== "none") {
    const { aqi, text } = forecastContext(forecast, profile.activityTime, now);
    const activityPeriod = periodForHour(Number(profile.activityTime.slice(0, 2)));
    const activityWhen = clockLabel(profile.activityTime);
    const precaution = outdoorPrecaution(aqi, sensitive);
    actions.push(candidate(precaution ?? "check-outdoors", activityPeriod, activityWhen, text, !!precaution));
  }

  if (profile.commute !== "home") {
    const commutePeriod = periodForHour(Number(profile.commuteTime.slice(0, 2)));
    const commuteWhen = clockLabel(profile.commuteTime);
    const { aqi, text } = forecastContext(forecast, profile.commuteTime, now);
    const activeTrip = profile.commute === "walk" || profile.commute === "cycle";
    const precaution = activeTrip || (aqi !== null && aqi >= 201) ? outdoorPrecaution(aqi, sensitive) : undefined;
    if (precaution) actions.push(candidate(precaution, commutePeriod, commuteWhen, text, true));
    if (profile.commute === "car" || profile.commute === "motorbike") {
      actions.push(candidate("keep_current_commute", commutePeriod, commuteWhen,
        `Your usual commute uses a ${profile.commute === "car" ? "car" : "motorbike"}.`));
    } else if (profile.commute === "transit") {
      actions.push(candidate("transit", commutePeriod, commuteWhen));
    } else if (!precaution) {
      actions.push(candidate("active-commute", commutePeriod, commuteWhen, text));
    }
  } else {
    actions.push(candidate("combine-errands", "afternoon", "Before your next trip"));
  }

  const currentAqi = forecast?.current?.aqi;
  if (forecast?.status === "fresh" && currentAqi != null && currentAqi >= 201) {
    const period = periodForHour(localHour(now, forecast.timezone));
    const precaution = outdoorPrecaution(currentAqi, sensitive);
    if (precaution) actions.unshift(candidate(precaution, period, "While this AQI level persists",
      `The current modeled US AQI is ${currentAqi}.`, true));
  }

  if (!actions.some(({ period }) => period === "morning")) {
    actions.push(candidate("check-outdoors", "morning", "Before going outside"));
  }

  actions.push(candidate(profile.exhaustFan ? "cooking-exhaust" : "cooking-low-smoke", "afternoon", "While cooking"));
  const window = forecast && ventilationWindow(forecast, profile, now);
  if (forecast && window) {
    actions.push(candidate("ventilation", periodForHour(localHour(window.start, forecast.timezone)), ventilationTiming(window, forecast.timezone),
      `The model shows a relative dip from ${formatHour(window.start, forecast.timezone, true)}. Recheck conditions first.`));
  } else {
    actions.push(candidate("ventilation", "evening", untimedVentilation));
  }

  if (profile.purifier) {
    actions.push(candidate("purifier", "evening", "When the household is indoors"));
  } else if (profile.budget === "flexible") {
    actions.push(candidate("filtration-option", "evening", "If considering a purchase"));
  } else if (!actions.some(({ period }) => period === "evening")) {
    actions.push(candidate("cooking-low-smoke", "evening", "At dinner"));
  }

  return actions
    .filter((action, index) => actions.findIndex(({ id, period }) => id === action.id && period === action.period) === index)
    .sort((left, right) => Number(right.required) - Number(left.required));
}

export function buildPlan(
  actions: Candidate[],
  forecast: Forecast | null,
  personalizedNote?: string,
): Plan {
  return planSchema.parse({
    source: forecast?.status === "demo" ? "demo" : personalizedNote ? "ai" : "rules",
    forecastStatus: forecast?.status ?? "unavailable",
    localDate: forecast?.localDate ?? null,
    note: personalizedNote ?? "Use these steps around your usual routine and check local advisories before heading out.",
    actions,
  });
}
