import guidance from "@/data/guidance.json";
import { aqiCategory, clockLabel, formatHour, localHour, lowerWindow, periodForHour, readingAtClock, windowLabel } from "./forecast";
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
    actions.push(candidate(restricted ? (lightActivity ? "shorten-activity" : "indoor-movement") : "check-outdoors", activityPeriod, activityWhen, text, restricted));
  }

  if (profile.commute !== "home") {
    const commutePeriod = periodForHour(Number(profile.commuteTime.slice(0, 2)));
    const commuteWhen = clockLabel(profile.commuteTime);
    if (profile.commute === "car" || profile.commute === "motorbike") {
      actions.push(candidate("keep_current_commute", commutePeriod, commuteWhen,
        `Your usual commute uses a ${profile.commute === "car" ? "car" : "motorbike"}.`));
    } else if (profile.commute === "transit") {
      actions.push(candidate("transit", commutePeriod, commuteWhen));
    } else {
      const { aqi, text } = forecastContext(forecast, profile.commuteTime, now);
      const restricted = aqi !== null && aqi >= threshold;
      actions.push(candidate(restricted ? "active-commute-pollution" : "active-commute", commutePeriod, commuteWhen, text, restricted));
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
