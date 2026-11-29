import { describe, expect, it } from "vitest";
import { DEFAULT_PROFILE } from "@/lib/constants";
import { DEMO_FORECAST } from "@/lib/forecast";
import { buildPlan, selectActions } from "@/lib/recommendation-engine";
import { planSchema } from "@/lib/schemas";

const now = DEMO_FORECAST.fetchedAt;

describe("recommendation rules", () => {
  it("picks indoor exercise, shared transport and no-cost indoor steps for the sample", () => {
    const result = selectActions(DEFAULT_PROFILE, DEMO_FORECAST, now);
    expect(result.map(({ id }) => id)).toEqual(["indoor-movement", "drive-less", "cooking-low-smoke", "ventilation"]);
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

  it("personalizes wording while retaining plan facts and impacts", () => {
    const actions = selectActions(DEFAULT_PROFILE, null, now);
    const basic = buildPlan(actions, null);
    const tailored = buildPlan(actions, null, { choices: actions.map(() => 1), focus: "budget" });
    expect(tailored.source).toBe("ai");
    expect(tailored.note).not.toBe(basic.note);
    for (const [index, action] of tailored.actions.entries()) {
      expect(action).toEqual({ ...basic.actions[index], what: actions[index].variants[1] });
    }
  });
});
