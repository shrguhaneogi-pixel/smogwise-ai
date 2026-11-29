import { describe, expect, it } from "vitest";
import { DEFAULT_PROFILE } from "@/lib/constants";
import { DEMO_FORECAST } from "@/lib/forecast";
import { applyPersonalization, personalizationOptions } from "@/lib/plan-personalization";
import { buildPlan, selectActions } from "@/lib/recommendation-engine";
import { actionSchema, planSchema } from "@/lib/schemas";
import guidance from "@/data/guidance.json";

const now = DEMO_FORECAST.fetchedAt;

describe("recommendation rules", () => {
  it("picks exposure precautions, a practical commute default and no-cost indoor steps", () => {
    const result = selectActions(DEFAULT_PROFILE, DEMO_FORECAST, now);
    expect(result.map(({ id }) => id)).toEqual(["avoid-prolonged", "keep_current_commute", "cooking-low-smoke", "ventilation"]);
    expect(result[0]).toMatchObject({ when: "7:00 AM", period: "morning", kind: "exposure", required: true });
    expect(result[1].impact).not.toMatch(/\d/);
    expect(planSchema.parse(buildPlan(result, DEMO_FORECAST)).source).toBe("demo");
  });

  it.each([
    [100, "check-outdoors", "check-outdoors"],
    [101, "check-outdoors", "shorten-activity"],
    [150, "check-outdoors", "shorten-activity"],
    [151, "reduce-prolonged", "avoid-prolonged"],
    [200, "reduce-prolonged", "avoid-prolonged"],
    [201, "avoid-prolonged", "indoor-movement"],
    [300, "avoid-prolonged", "indoor-movement"],
    [301, "indoor-movement", "hazardous-sensitive"],
  ])("applies AQI %i precautions for general and sensitive households", (aqi, general, sensitive) => {
    const forecast = { ...DEMO_FORECAST, hours: DEMO_FORECAST.hours.map((reading) => ({ ...reading, aqi })) };
    const adultProfile = { ...DEFAULT_PROFILE, children: false, olderAdults: false };
    expect(selectActions(adultProfile, forecast, now)[0].id).toBe(general);
    expect(selectActions({ ...adultProfile, olderAdults: true }, forecast, now)[0].id).toBe(sensitive);
    expect(selectActions(DEFAULT_PROFILE, forecast, now)[0].id).toBe(sensitive);
  });

  it("protects a sensitive household during current hazardous conditions even without outdoor plans", () => {
    const profile = { ...DEFAULT_PROFILE, activity: "none", commute: "home" } as const;
    const forecast = { ...DEMO_FORECAST, status: "fresh", current: { ...DEMO_FORECAST.current!, aqi: 301 } } as const;
    const actions = selectActions(profile, forecast, now);
    expect(actions[0]).toMatchObject({ id: "hazardous-sensitive", required: true });
    expect(actions[0].why).toContain("too hot or smoky");
    expect(actions.find(({ id }) => id === "ventilation")?.why).toContain("indoor heat and cooking fumes");
    expect(planSchema.parse(buildPlan(actions, forecast)).source).toBe("rules");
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

  it("warns active households when morning routines have elapsed and preserves upcoming timed precautions", () => {
    const fresh = { ...DEMO_FORECAST, status: "fresh" as const };
    const eveningNow = fresh.hours[18].time + 1800; // 6:30 PM
    const eveningForecast = { ...fresh, current: { time: eveningNow, aqi: 135, pm25: 55, pm10: 56 } };
    const eveningActions = selectActions(DEFAULT_PROFILE, eveningForecast, eveningNow);
    expect(eveningActions[0]).toMatchObject({ id: "shorten-activity", period: "evening", when: "While this AQI level persists", required: true });
    expect(eveningActions.find(({ id }) => id === "check-outdoors")?.when).toBe("7:00 AM · next routine");
    expect(eveningActions.find(({ id }) => id === "keep_current_commute")?.when).toBe("9:00 AM · next commute");

    // General adult (non-sensitive) at 6:30 PM with current AQI 165 still receives current-level precaution
    const generalAdult = { ...DEFAULT_PROFILE, children: false, olderAdults: false };
    const generalEvening = selectActions(generalAdult, { ...fresh, current: { time: eveningNow, aqi: 165, pm25: 75, pm10: 80 } }, eveningNow);
    expect(generalEvening[0]).toMatchObject({ id: "reduce-prolonged", period: "evening", when: "While this AQI level persists", required: true });

    // Stale/demo/no-routine cases preserve expected guardrails
    expect(selectActions({ ...DEFAULT_PROFILE, activity: "none", commute: "home" }, { ...fresh, current: { time: eveningNow, aqi: 180, pm25: 80, pm10: 90 } }, eveningNow)
      .some(({ when }) => when === "While this AQI level persists")).toBe(false);

    const severeNow = fresh.hours[9].time + 900; // 9:15 AM
    const severeForecast = {
      ...fresh,
      current: { time: severeNow, aqi: 240, pm25: 190, pm10: 210 },
      hours: fresh.hours.map((reading, index) => (index === 10 ? { ...reading, aqi: 250 } : reading)),
    };
    const morningProfile = { ...DEFAULT_PROFILE, activityTime: "10:00", commute: "home" as const };
    const morningActions = selectActions(morningProfile, severeForecast, severeNow);
    expect(morningActions.filter(({ id, period }) => id === "indoor-movement" && period === "morning").map(({ when }) => when))
      .toEqual(["While this AQI level persists", "10:00 AM"]);
  });

  it("keeps a current exposure warning alongside a stronger warning later in the day", () => {
    const forecast = {
      ...DEMO_FORECAST,
      status: "fresh" as const,
      current: { ...DEMO_FORECAST.current!, aqi: 180 },
      hours: DEMO_FORECAST.hours.map((reading, hour) => hour === 17 ? { ...reading, aqi: 350 } : reading),
    };
    const actions = selectActions({ ...DEFAULT_PROFILE, activityTime: "17:00", commute: "home" }, forecast, now);
    expect(actions.filter(({ required }) => required)).toMatchObject([
      { id: "avoid-prolonged", when: "While this AQI level persists" },
      { id: "hazardous-sensitive", when: "5:00 PM", why: expect.not.stringContaining("shortening active outdoor play") },
    ]);
    expect(actions[1].why).toContain("Children can be more affected by particle pollution");
  });

  it("prioritizes deferring a nonessential motorbike trip during forecast hazardous pollution", () => {
    const forecast = {
      ...DEMO_FORECAST,
      status: "fresh" as const,
      current: { ...DEMO_FORECAST.current!, aqi: 60 },
      hours: DEMO_FORECAST.hours.map((reading, hour) => hour === 17 ? { ...reading, aqi: 350 } : reading),
    };
    const profile = { ...DEFAULT_PROFILE, commute: "motorbike", commuteTime: "17:00", activity: "none" } as const;
    const actions = selectActions(profile, forecast, now);
    const options = personalizationOptions(profile, actions);
    expect(actions[0]).toMatchObject({ id: "motorbike-defer", required: true, when: "5:00 PM" });
    expect(options.fields.commuteOption.options).toContain("keep_current_commute");
    const result = applyPersonalization(actions, options, options.schema.parse({
      commuteOption: "conditional_transit", morning: "keep_rule_order", afternoon: "keep_rule_order",
      evening: "keep_current_commute", summaryFact: "household", tradeoff: "commute",
    }));
    expect(result.actions.filter(({ period }) => period === "evening").slice(0, 2).map(({ id }) => id))
      .toEqual(["motorbike-defer", "conditional_transit"]);
  });

  it("bases active-commute choices on the trip's own forecast for a general household", () => {
    const profile = {
      ...DEFAULT_PROFILE, children: false, olderAdults: false, commute: "cycle", commuteTime: "13:00", activityTime: "17:00",
    } as const;
    const forecast = {
      ...DEMO_FORECAST,
      status: "fresh" as const,
      current: { ...DEMO_FORECAST.current!, aqi: 60 },
      hours: DEMO_FORECAST.hours.map((reading, hour) => ({ ...reading, aqi: hour === 13 ? 240 : hour === 17 ? 350 : 60 })),
    };
    const dangerousTrip = selectActions({ ...profile, activity: "none" }, forecast, now);
    expect(personalizationOptions(profile, dangerousTrip).fields.commuteOption.options).toEqual(["no_commute_change"]);
    const milderTrip = selectActions({ ...profile, commuteTime: "12:00" }, forecast, now);
    expect(personalizationOptions(profile, milderTrip).fields.commuteOption.options).toEqual(["keep_active_commute", "conditional_remote_or_shift"]);
  });

  it("keeps heat, fumes and necessary ventilation in AI-selected indoor guidance", () => {
    const profile = { ...DEFAULT_PROFILE, purifier: true, budget: "low" } as const;
    const actions = selectActions(profile, DEMO_FORECAST, now);
    const options = personalizationOptions(profile, actions);
    const result = applyPersonalization(actions, options, options.schema.parse({
      commuteOption: "keep_current_commute", morning: "keep_rule_order", afternoon: "keep_rule_order",
      evening: "keep_rule_order", summaryFact: "equipment", tradeoff: "ventilation",
    }));
    expect(result.note).toMatch(/heat nor fumes require ventilation/i);
    expect(result.note).toMatch(/required vents open/i);
    expect(result.actions.find(({ id }) => id === "ventilation")?.why).toMatch(/only when indoor heat and cooking fumes are under control/i);
    expect(result.actions.find(({ id }) => id === "purifier")?.why).toMatch(/ventilation/i);
    expect(() => buildPlan(result.actions, DEMO_FORECAST, result.note)).not.toThrow();
  });

  it("adapts to low/flexible/no-spend budgets, household size, motorbike and active commutes without duplicating cards", () => {
    const cleanDipForecast = {
      ...DEMO_FORECAST,
      status: "fresh" as const,
      current: { ...DEMO_FORECAST.current!, aqi: 120 },
      hours: DEMO_FORECAST.hours.map((reading, hour) => ({
        ...reading,
        aqi: hour === 15 || hour === 16 ? 80 : 120,
      })),
    };

    const noSpendActions = selectActions({
      ...DEFAULT_PROFILE, activity: "none", commute: "home", exhaustFan: false, purifier: false, budget: "no-spend", householdSize: 5,
    }, cleanDipForecast, now);
    expect(noSpendActions.filter(({ id }) => id === "cooking-low-smoke")).toHaveLength(1);
    expect(noSpendActions.find(({ id }) => id === "clean-room-seal")).toMatchObject({ period: "evening" });
    expect(noSpendActions.find(({ id }) => id === "clean-room-seal")?.why).toContain("household of 5");

    const lowBudgetActions = selectActions({
      ...DEFAULT_PROFILE, budget: "low", purifier: false,
    }, DEMO_FORECAST, now);
    expect(lowBudgetActions.find(({ id }) => id === "diy-filtration")).toMatchObject({ period: "evening" });
    expect(lowBudgetActions.find(({ id }) => id === "diy-filtration")?.why).toMatch(/particle filters within your budget.+required ventilation open/i);

    const flexibleActions = selectActions({
      ...DEFAULT_PROFILE, budget: "flexible", purifier: false,
    }, DEMO_FORECAST, now);
    expect(flexibleActions.find(({ id }) => id === "filtration-option")).toMatchObject({ period: "evening" });

    const motorbikeGeneral = selectActions({
      ...DEFAULT_PROFILE, children: false, olderAdults: false, commute: "motorbike", activity: "none",
    }, DEMO_FORECAST, now);
    expect(motorbikeGeneral.some(({ id, required }) => id === "motorbike-respirator" && required)).toBe(true);
    expect(motorbikeGeneral.some(({ id }) => id === "keep_current_commute")).toBe(true);

    const motorbikeClean = selectActions({
      ...DEFAULT_PROFILE, children: false, olderAdults: false, commute: "motorbike", activity: "none",
    }, { ...DEMO_FORECAST, hours: DEMO_FORECAST.hours.map((r) => ({ ...r, aqi: 85 })) }, now);
    expect(motorbikeClean.some(({ id }) => id === "motorbike-respirator")).toBe(false);

    const smallHousehold = selectActions({
      ...DEFAULT_PROFILE, householdSize: 2, purifier: true, commute: "home", exhaustFan: true,
    }, DEMO_FORECAST, now);
    expect(smallHousehold.find(({ id }) => id === "purifier")?.why).not.toContain("household of 2");
    expect(smallHousehold.find(({ id }) => id === "cooking-exhaust")?.why).toContain("incense");

    const cycleProfile = { ...DEFAULT_PROFILE, commute: "cycle" as const, activity: "none" as const };
    const cycleActions = selectActions(cycleProfile, DEMO_FORECAST, now);
    expect(cycleActions.some(({ id }) => id === "conditional_remote_or_shift")).toBe(true);
    const cycleOptions = personalizationOptions(cycleProfile, cycleActions);
    expect(cycleOptions.fields.commuteOption.options).toEqual(["keep_active_commute", "conditional_remote_or_shift"]);
    const shifted = applyPersonalization(cycleActions, cycleOptions, cycleOptions.schema.parse({
      commuteOption: "conditional_remote_or_shift",
      morning: "keep_rule_order",
      afternoon: "keep_rule_order",
      evening: "keep_rule_order",
      summaryFact: "winter_smog",
      tradeoff: "commute",
    }));
    expect(shifted.actions.some(({ id }) => id === "conditional_remote_or_shift")).toBe(true);
    expect(shifted.actions.find(({ id }) => id === "conditional_remote_or_shift")?.why).toContain("Illustrative US AQI");
    expect(shifted.note).toContain("Winter inversions");

    // Severe AQI (>= 201) prevents AI from reverting walk/cycle back to keep_active_commute
    const severeWalkProfile = { ...DEFAULT_PROFILE, commute: "walk" as const, commuteTime: "10:00", activity: "none" as const };
    const severeWalkForecast = { ...DEMO_FORECAST, hours: DEMO_FORECAST.hours.map((r) => ({ ...r, aqi: 240 })) };
    const severeWalkActions = selectActions(severeWalkProfile, severeWalkForecast, now);
    const severeWalkOptions = personalizationOptions(severeWalkProfile, severeWalkActions);
    expect(severeWalkOptions.fields.commuteOption.options).toEqual(["no_commute_change"]);
  });

  it("never exceeds planSchema bounds (3..8 actions, why<=500, note<=280) across profile and time-of-day combinations", () => {
    const times = [DEMO_FORECAST.hours[8].time, DEMO_FORECAST.hours[12].time + 1800, DEMO_FORECAST.hours[19].time];
    const budgets = ["no-spend", "low", "flexible"] as const;
    const commutes = ["car", "motorbike", "transit", "walk", "cycle", "home"] as const;
    for (const checkNow of times) {
      const severeForecast = {
        ...DEMO_FORECAST,
        status: "fresh" as const,
        current: { time: checkNow, aqi: 340, pm25: 250, pm10: 300 },
        hours: DEMO_FORECAST.hours.map((r) => ({ ...r, aqi: 340 })),
      };
      for (const commute of commutes) {
        for (const budget of budgets) {
          for (const purifier of [false, true]) {
            const p = {
              ...DEFAULT_PROFILE,
              householdSize: 8,
              children: true,
              olderAdults: true,
              commute,
              commuteTime: "18:00",
              activity: "exercise" as const,
              activityTime: "14:00",
              budget,
              purifier,
            };
            const actions = selectActions(p, severeForecast, checkNow);
            expect(actions.length).toBeGreaterThanOrEqual(3);
            expect(actions.length).toBeLessThanOrEqual(8);
            const keys = actions.map((a) => `${a.period}:${a.id}:${a.when}`);
            expect(new Set(keys).size).toBe(keys.length);
            const built = planSchema.parse(buildPlan(actions, severeForecast));
            for (const action of built.actions) {
              expect(action.impact).not.toMatch(/\d/);
            }
          }
        }
      }
    }
    const entrySchema = actionSchema.pick({ kind: true, source: true, what: true, why: true, impact: true });
    for (const [id, entry] of Object.entries(guidance)) {
      expect(entrySchema.parse(entry)).toBeTruthy();
      expect(id.length).toBeLessThanOrEqual(60);
    }
  });
});
