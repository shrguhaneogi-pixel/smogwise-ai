import guidance from "@/data/guidance.json";
import { aqiCategory, clockLabel, formatHour, localDate, localHour, periodForHour, readingAtClock, untimedVentilation, ventilationTiming, ventilationWindow } from "./forecast";
import { planSchema, type Action, type Forecast, type Period, type Plan, type Profile } from "./schemas";

type Rule = keyof typeof guidance;
type Guidance = Pick<Action, "kind" | "source" | "why" | "impact" | "what">;
const catalog = guidance as Record<Rule, Guidance>;
export type Candidate = Action & { required: boolean };

export function ruleGuidance(id: Rule): Guidance {
  return catalog[id];
}

function candidate(id: Rule, period: Period, when: string, context?: string, required = false): Candidate {
  const rule = catalog[id];
  return { ...rule, id, period, when, required, why: context ? `${context} ${rule.why}` : rule.why };
}

export function commuteChoices(commute: Candidate, budget: Profile["budget"]): Record<string, Candidate> {
  const budgetCheck = budget === "no-spend"
    ? " Consider it only if it adds no cost."
    : budget === "low"
      ? " Confirm low-cost fares or shared fuel splits before switching."
      : " Check the total cost before switching.";
  return {
    keep_current_commute: commute,
    conditional_transit: candidate("conditional_transit", commute.period, commute.when,
      `A workable route could replace your usual private trip.${budgetCheck}`),
    conditional_carpool: candidate("conditional_carpool", commute.period, commute.when,
      `An existing ride that suits your schedule could replace your usual private trip.${budgetCheck}`),
  };
}

function isClockElapsedToday(forecast: Forecast | null, clock: string, now: number) {
  if (!forecast || forecast.status !== "fresh") return false;
  if (forecast.localDate !== localDate(now, forecast.timezone)) return false;
  const hour = Number(clock.slice(0, 2));
  const minute = Number(clock.slice(3, 5));
  return forecast.hours.some((reading) =>
    localHour(reading.time, forecast.timezone) === hour && reading.time + (minute + 1) * 60 <= now,
  );
}

function forecastContext(forecast: Forecast | null, clock: string, now: number) {
  const reading = forecast ? readingAtClock(forecast, clock, now) : undefined;
  const aqi = reading?.aqi ?? null;
  const severity = aqiCategory(aqi);
  const basis = forecast?.status === "demo" ? "Illustrative" : "Modeled";
  const text = severity ? `${basis} US AQI near ${clockLabel(clock)} is ${aqi} (${severity.label.toLowerCase()}).` : undefined;
  return { aqi, text, elapsedToday: reading === undefined && isClockElapsedToday(forecast, clock, now) };
}

function sensitiveContext(profile: Pick<Profile, "children" | "olderAdults">) {
  if (profile.children && profile.olderAdults) return "Children and older adults can be more affected by particle pollution.";
  if (profile.children) return "Children can be more affected by particle pollution.";
  if (profile.olderAdults) return "Older adults can be more affected by particle pollution.";
  return undefined;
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
  const memberNote = sensitiveContext(profile);

  if (profile.activity !== "none") {
    const { aqi, text, elapsedToday } = forecastContext(forecast, profile.activityTime, now);
    const activityPeriod = periodForHour(Number(profile.activityTime.slice(0, 2)));
    const activityWhen = elapsedToday ? `${clockLabel(profile.activityTime)} · next routine` : clockLabel(profile.activityTime);
    const precaution = outdoorPrecaution(aqi, sensitive);
    const contextParts = [text, precaution ? memberNote : undefined, elapsedToday ? "Today's scheduled time has already passed; review live conditions before your next outing." : undefined].filter(Boolean);
    actions.push(candidate(precaution ?? "check-outdoors", activityPeriod, activityWhen, contextParts.join(" ") || undefined, !!precaution));
  }

  if (profile.commute !== "home") {
    const commutePeriod = periodForHour(Number(profile.commuteTime.slice(0, 2)));
    const { aqi, text, elapsedToday } = forecastContext(forecast, profile.commuteTime, now);
    const commuteWhen = elapsedToday ? `${clockLabel(profile.commuteTime)} · next commute` : clockLabel(profile.commuteTime);
    const activeTrip = profile.commute === "walk" || profile.commute === "cycle";
    const severeTrip = aqi !== null && aqi >= 201;
    let precaution = activeTrip || severeTrip ? outdoorPrecaution(aqi, sensitive) : undefined;
    if (profile.commute === "motorbike" && aqi !== null && (aqi >= 151 || (sensitive && aqi >= 101))) {
      precaution = severeTrip ? "motorbike-defer" : "motorbike-respirator";
    }
    if (precaution) {
      actions.push(candidate(precaution, commutePeriod, commuteWhen, text, true));
    }
    if (profile.commute === "car" || profile.commute === "motorbike") {
      actions.push(candidate("keep_current_commute", commutePeriod, commuteWhen,
        `Your usual commute uses a ${profile.commute === "car" ? "car" : "motorbike"}.`));
    } else if (profile.commute === "transit") {
      actions.push(candidate("transit", commutePeriod, commuteWhen));
    } else if (!precaution) {
      actions.push(candidate("active-commute", commutePeriod, commuteWhen, text));
    } else {
      actions.push(candidate("conditional_remote_or_shift", commutePeriod, commuteWhen, text, severeTrip));
    }
  } else {
    const groupNote = profile.householdSize >= 4 ? `Coordinate stops for your household of ${profile.householdSize} into one consolidated run.` : undefined;
    actions.push(candidate("combine-errands", "afternoon", "Before your next trip", groupNote));
  }

  const currentAqi = forecast?.current?.aqi ?? null;
  if (forecast?.status === "fresh" && currentAqi !== null) {
    const currentPrecaution = outdoorPrecaution(currentAqi, sensitive);
    const needsCurrentAlert = currentAqi >= 201 || profile.activity !== "none" || profile.commute !== "home";
    if (currentPrecaution && needsCurrentAlert) {
      const period = periodForHour(localHour(now, forecast.timezone));
      actions.unshift(candidate(currentPrecaution, period, "While this AQI level persists",
        `The current modeled US AQI is ${currentAqi}.${memberNote ? ` ${memberNote}` : ""}`, true));
    }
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
    const roomContext = profile.householdSize >= 4
      ? `Use the purifier in a comfortably cool room your household of ${profile.householdSize} shares.`
      : undefined;
    actions.push(candidate("purifier", "evening", "When the household is indoors", roomContext));
  } else if (profile.budget === "flexible") {
    actions.push(candidate("filtration-option", "evening", "If considering a purchase"));
  } else if (profile.budget === "low") {
    actions.push(candidate("diy-filtration", "evening", "When weighing low-cost options"));
  } else if (!actions.some(({ period }) => period === "evening")) {
    actions.push(candidate("clean-room-seal", "evening", "When settling in indoors",
      profile.householdSize >= 4 ? `Keep one shared interior room low-smoke for your household of ${profile.householdSize}.` : undefined));
  }

  const seen = new Set<string>();
  return actions
    .filter((action) => {
      const key = `${action.id}|${action.period}|${action.when}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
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
