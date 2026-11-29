import { z } from "zod";
import { readUpstreamJson } from "./api";
import { aqiCategory, localHour, periodForHour } from "./forecast";
import { applyPersonalization, personalizationOptions } from "./plan-personalization";
import type { Candidate } from "./recommendation-engine";
import type { Forecast, Profile } from "./schemas";

const groqResponse = z.object({
  choices: z.array(z.object({
    finish_reason: z.literal("stop"),
    message: z.object({ content: z.string().max(1800) }),
  })).length(1),
});

const REASONING_MODEL_PATTERN = /^openai\/gpt-oss/i;

function coarseEnvironment(forecast: Forecast | null) {
  if (!forecast) return { aqiBand: "unknown", peakBand: "unknown", dominantPollutant: null, daypartNow: null };
  const currentAqi = forecast.current?.aqi ?? null;
  const peakAqi = forecast.hours.reduce<number | null>((max, h) => h.aqi != null && (max === null || h.aqi > max) ? h.aqi : max, null);
  const pm25 = forecast.current?.pm25;
  const pm10 = forecast.current?.pm10;
  const dominantPollutant = pm25 != null && pm10 != null && pm10 > 0
    ? (pm25 >= pm10 * 0.5 ? "pm25" : pm25 < pm10 * 0.35 ? "pm10" : "balanced")
    : pm25 != null ? "pm25" : pm10 != null ? "pm10" : null;
  return {
    aqiBand: aqiCategory(currentAqi)?.tone ?? "unknown",
    peakBand: aqiCategory(peakAqi)?.tone ?? "unknown",
    dominantPollutant,
    daypartNow: periodForHour(localHour(forecast.fetchedAt, forecast.timezone)),
  };
}

export async function personalize(profile: Profile, forecast: Forecast | null, actions: Candidate[]) {
  const apiKey = process.env.GROQ_API_KEY?.trim();
  if (!apiKey) return undefined;

  const model = process.env.GROQ_MODEL?.trim() || "openai/gpt-oss-20b";
  const options = personalizationOptions(profile, actions);
  const fields = Object.fromEntries(Object.entries(options.fields).map(([field, definition]) => [field, {
    type: "string", enum: definition.options,
  }]));
  const { householdSize, children, olderAdults, commute, activity, budget, exhaustFan, purifier } = profile;

  try {
    const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(7000),
      body: JSON.stringify({
        model,
        max_completion_tokens: 550,
        ...(REASONING_MODEL_PATTERN.test(model) ? { reasoning_effort: "low" } : {}),
        messages: [
          { role: "system", content: "Select approved actions and facts for this winter-smog clean-air routine. Pick the optional action to feature in each daypart, an eligible commute option, and one summary fact and tradeoff suited to the pollution band, household composition and budget. Required exposure precautions always lead their daypart. Treat transit and carpool availability as unknown; keep the usual commute if a shared option does not fit. Return only the IDs in the schema." },
          { role: "user", content: JSON.stringify({
            profile: { householdSize, children, olderAdults, commute, activity, budget, exhaustFan, purifier },
            forecastStatus: forecast?.status ?? "unavailable",
            conditions: coarseEnvironment(forecast),
            actions: actions.map(({ id, period, what, required, kind }) => ({ id, period, what, required, kind })),
            commuteOptions: Object.values(options.alternatives).map(({ id, what }) => ({ id, what })),
            facts: options.facts, tradeoffs: options.tradeoffs,
          }) },
        ],
        response_format: {
          type: "json_schema",
          json_schema: {
            name: "clean_air_plan_personalization", strict: true,
            schema: {
              type: "object", additionalProperties: false,
              required: Object.keys(fields), properties: fields,
            },
          },
        },
      }),
    });
    if (!response.ok) {
      console.warn(`[smogwise:ai] Groq returned HTTP ${response.status}`);
      return undefined;
    }
    const result = groqResponse.parse(await readUpstreamJson(response));
    const selection = options.schema.parse(JSON.parse(result.choices[0].message.content));
    return applyPersonalization(actions, options, selection);
  } catch (error) {
    console.warn("[smogwise:ai] Falling back to rules:", error instanceof Error ? error.name : "Error");
    return undefined;
  }
}
