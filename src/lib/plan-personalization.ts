import { z } from "zod";
import { commuteChoices, ruleGuidance, type Candidate } from "./recommendation-engine";
import type { Period, Profile } from "./schemas";

const periods: Period[] = ["morning", "afternoon", "evening"];
const defaultPriority = "keep_rule_order";

function extractAqiPrefix(why: string) {
  const match = why.match(/^(?:Modeled|Illustrative) US AQI near [^.]+\./);
  return match ? `${match[0]} ` : "";
}

export function personalizationOptions(profile: Profile, actions: Candidate[]) {
  const usualCommute = actions.find(({ id }) => id === "keep_current_commute");
  const activeShiftCommute = actions.find(({ id }) => id === "active-commute" || id === "conditional_remote_or_shift");
  const commutePrecautionSevere = actions.some(({ id, required }) =>
    required && (id === "indoor-movement" || id === "hazardous-sensitive"));
  let alternatives: Record<string, Candidate> = {};
  let commuteTargetId: string | null = null;
  if (usualCommute) {
    alternatives = commuteChoices(usualCommute, profile.budget);
    commuteTargetId = "keep_current_commute";
  } else if (activeShiftCommute && (profile.commute === "walk" || profile.commute === "cycle") && !commutePrecautionSevere) {
    const aqiPrefix = extractAqiPrefix(activeShiftCommute.why);
    const activeRule = ruleGuidance("active-commute");
    const shiftRule = ruleGuidance("conditional_remote_or_shift");
    commuteTargetId = activeShiftCommute.id;
    alternatives = {
      keep_active_commute: {
        ...activeShiftCommute,
        ...activeRule,
        id: "active-commute",
        why: `${aqiPrefix}${activeRule.why}`,
      },
      conditional_remote_or_shift: {
        ...activeShiftCommute,
        ...shiftRule,
        id: "conditional_remote_or_shift",
        why: `${aqiPrefix}${shiftRule.why}`,
      },
    };
  }

  const facts: Record<string, string> = { schedule: "Start with changes that fit your daily schedule." };
  if (profile.children || profile.olderAdults) {
    const members = profile.children && profile.olderAdults ? "children and older adults" : profile.children ? "children" : "older adults";
    facts.household = `Your household includes ${members}, so plan outdoor time around the exposure precautions.`;
  }
  if (profile.householdSize >= 4) {
    facts.household_size = `Coordinating indoor air and errands for ${profile.householdSize} people multiplies each routine shift.`;
  }
  if (profile.purifier) facts.equipment = "Use the purifier you already have in the closed room your household uses most.";
  if (profile.budget === "no-spend") facts.budget = "Start with steps that fit your no-extra-spending budget.";
  else if (profile.budget === "low") facts.budget = "Focus on low-cost sealing, basic particle filters and masks before larger purchases.";
  if (actions.some(({ id }) => id === "avoid-prolonged" || id === "indoor-movement" || id === "hazardous-sensitive")) {
    facts.winter_smog = "Winter inversions trap fine particles near the ground, so keeping smoke out indoors is essential.";
  }

  const tradeoffs: Record<string, string> = {
    exposure: "Check local conditions and keep the outdoor precautions when choosing between activities.",
    source_control: "Reducing cooking smoke and avoiding incense lowers indoor particle levels without buying equipment.",
  };
  if (usualCommute || activeShiftCommute) tradeoffs.commute = "Compare cost, route safety and time outdoors before changing how you commute.";
  if (actions.some(({ id }) => id === "combine-errands")) {
    tradeoffs.emissions = "Grouping necessary errands avoids separate vehicle trips and cold-start emissions.";
  }
  if (actions.some(({ id }) => id === "ventilation")) {
    tradeoffs.ventilation = "Keep windows shut during peak smog and only air out briefly if outdoor AQI dips.";
  }

  function priorities(period: Period) {
    return [defaultPriority, ...actions.filter((action) => action.period === period && !action.required).map(({ id }) => id)];
  }

  const fields = {
    commuteOption: z.enum(commuteTargetId ? Object.keys(alternatives) : ["no_commute_change"]),
    morning: z.enum(priorities("morning")),
    afternoon: z.enum(priorities("afternoon")),
    evening: z.enum(priorities("evening")),
    summaryFact: z.enum(Object.keys(facts)),
    tradeoff: z.enum(Object.keys(tradeoffs)),
  };

  return { alternatives, commuteTargetId, facts, tradeoffs, fields, schema: z.strictObject(fields) };
}

type Options = ReturnType<typeof personalizationOptions>;
type Selection = z.infer<Options["schema"]>;

export function applyPersonalization(actions: Candidate[], options: Options, selection: Selection) {
  const prioritized = periods.flatMap((period) => {
    const daypart = actions.filter((action) => action.period === period);
    const required = daypart.filter((action) => action.required);
    const optional = daypart.filter((action) => !action.required);
    const priority = optional.find(({ id }) => id === selection[period]);
    return [...required, ...(priority ? [priority] : []), ...optional.filter((action) => action !== priority)];
  });
  return {
    actions: prioritized.map((action) =>
      options.commuteTargetId && action.id === options.commuteTargetId
        ? options.alternatives[selection.commuteOption] ?? action
        : action),
    note: `${options.facts[selection.summaryFact]} ${options.tradeoffs[selection.tradeoff]}`,
  };
}
