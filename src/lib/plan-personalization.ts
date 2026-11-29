import { z } from "zod";
import { commuteChoices, type Candidate } from "./recommendation-engine";
import type { Period, Profile } from "./schemas";

const periods: Period[] = ["morning", "afternoon", "evening"];
const defaultPriority = "keep_rule_order";

export function personalizationOptions(profile: Profile, actions: Candidate[]) {
  const usualCommute = actions.find(({ id }) => id === "keep_current_commute");
  const alternatives: Record<string, Candidate> = usualCommute ? commuteChoices(usualCommute, profile.budget) : {};
  const facts: Record<string, string> = { schedule: "Start with changes that fit your daily schedule." };
  if (profile.children || profile.olderAdults) {
    const members = profile.children && profile.olderAdults ? "children and older adults" : profile.children ? "children" : "older adults";
    facts.household = `Your household includes ${members}, so plan outdoor time around the exposure precautions.`;
  }
  if (profile.purifier) facts.equipment = "Use the purifier you already have in the room your household uses most.";
  if (profile.budget === "no-spend") facts.budget = "Start with steps that fit your no-extra-spending budget.";

  const tradeoffs: Record<string, string> = {
    exposure: "Check local conditions and keep the outdoor precautions when choosing between activities.",
    source_control: "Reducing cooking smoke can lower indoor particle levels without buying equipment.",
  };
  if (usualCommute) tradeoffs.commute = "Compare cost and time outdoors before changing how you get to work.";
  if (actions.some(({ id }) => id === "combine-errands")) {
    tradeoffs.emissions = "Grouping necessary errands can avoid separate vehicle trips.";
  }

  function priorities(period: Period) {
    return [defaultPriority, ...actions.filter((action) => action.period === period && !action.required).map(({ id }) => id)];
  }

  const fields = {
    commuteOption: z.enum(usualCommute ? Object.keys(alternatives) : ["no_commute_change"]),
    morning: z.enum(priorities("morning")),
    afternoon: z.enum(priorities("afternoon")),
    evening: z.enum(priorities("evening")),
    summaryFact: z.enum(Object.keys(facts)),
    tradeoff: z.enum(Object.keys(tradeoffs)),
  };

  return { alternatives, facts, tradeoffs, fields, schema: z.strictObject(fields) };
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
    actions: prioritized.map((action) => action.id === "keep_current_commute" ? options.alternatives[selection.commuteOption] : action),
    note: `${options.facts[selection.summaryFact]} ${options.tradeoffs[selection.tradeoff]}`,
  };
}
