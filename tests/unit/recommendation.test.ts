import { describe, expect, it } from "vitest";
import { DEFAULT_PROFILE } from "@/lib/constants";
import { DEMO_FORECAST } from "@/lib/forecast";
import { applyPersonalization, personalizationOptions } from "@/lib/plan-personalization";
import { buildPlan, selectActions } from "@/lib/recommendation-engine";
import { planSchema } from "@/lib/schemas";

const now = DEMO_FORECAST.fetchedAt;

describe("recommendation rules", () => {
  it("picks indoor exercise, a practical commute default and no-cost indoor steps", () => {
    const result = selectActions(DEFAULT_PROFILE, DEMO_FORECAST, now);
    expect(result.map(({ id }) => id)).toEqual(["indoor-movement", "keep_current_commute", "cooking-low-smoke", "ventilation"]);
    expect(result[0]).toMatchObject({ when: "7:00 AM", period: "morning", kind: "exposure" });
    expect(result[1].impact).not.toMatch(/\d/);
    expect(planSchema.parse(buildPlan(result, DEMO_FORECAST)).source).toBe("demo");
  });

  it("treats children and older adults as sensitive at the same modeled level", () => {
    const forecast = { ...DEMO_FORECAST, hours: DEMO_FORECAST.hours.map((reading) => ({ ...reading, aqi: 101 })) };
    const adultProfile = { ...DEFAULT_PROFILE, children: false, olderAdults: false };
    expect(selectActions(adultProfile, forecast, now)[0].id).toBe("check-outdoors");
    expect(selectActions({ ...adultProfile, olderAdults: true }, forecast, now)[0].id).toBe("indoor-movement");
    expect(selectActions(DEFAULT_PROFILE, forecast, now)[0].id).toBe("indoor-movement");
  });

  it("keeps all dayparts and adapts to existing equipment and commute", () => {
    const profile = { ...DEFAULT_PROFILE, commute: "home", activity: "none", exhaustFan: true, purifier: true } as const;
    const result = selectActions(profile, null, now);
    expect(new Set(result.map(({ period }) => period))).toEqual(new Set(["morning", "afternoon", "evening"]));
    expect(result.map(({ id }) => id)).toEqual(["combine-errands", "check-outdoors", "cooking-exhaust", "ventilation", "purifier"]);
    expect(buildPlan(result, null)).toMatchObject({ source: "rules", forecastStatus: "unavailable", localDate: null });
  });

  it("keeps stale and missing measurements out of timing advice", () => {
    const stale = { ...DEMO_FORECAST, status: "stale" } as const;
    const result = selectActions(DEFAULT_PROFILE, stale, now);
    expect(result[0].id).toBe("check-outdoors");
    expect(result.map(({ why }) => why).join(" ")).not.toContain("Modeled US AQI");
    expect(result.find(({ id }) => id === "ventilation")?.when).toBe("Before opening windows");
  });

  it("changes optional order without replacing or removing approved actions", () => {
    const profile = { ...DEFAULT_PROFILE, commute: "home" } as const;
    const actions = selectActions(profile, null, now);
    const options = personalizationOptions(profile, actions);
    const decision = options.schema.parse({
      commuteOption: "no_commute_change", morning: "keep_rule_order", afternoon: "cooking-low-smoke",
      evening: "keep_rule_order", summaryFact: "household", tradeoff: "emissions",
    });
    const result = applyPersonalization(actions, options, decision);
    expect(result.actions.filter(({ period }) => period === "afternoon").map(({ id }) => id))
      .toEqual(["cooking-low-smoke", "combine-errands"]);
    expect(result.actions).toEqual(expect.arrayContaining(actions));
    expect(result.note).toContain("children");
    expect(options.fields.commuteOption.options).toEqual(["no_commute_change"]);
  });
});
