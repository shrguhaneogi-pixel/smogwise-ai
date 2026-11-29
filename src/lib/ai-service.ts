import { z } from "zod";
import { readUpstreamJson } from "./api";
import { applyPersonalization, personalizationOptions } from "./plan-personalization";
import type { Candidate } from "./recommendation-engine";
import type { Forecast, Profile } from "./schemas";

const groqResponse = z.object({
  choices: z.array(z.object({
    finish_reason: z.literal("stop"),
    message: z.object({ content: z.string().max(1800) }),
  })).length(1),
});
export async function personalize(profile: Profile, forecast: Forecast | null, actions: Candidate[]) {
  const apiKey = process.env.GROQ_API_KEY?.trim();
  if (!apiKey) return undefined;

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
        model: process.env.GROQ_MODEL?.trim() || "openai/gpt-oss-20b",
        max_completion_tokens: 550,
        reasoning_effort: "low",
        messages: [
          { role: "system", content: "Select approved actions and facts for this clean-air routine. Pick the optional action to feature in each daypart, an eligible commute option, and one summary fact and tradeoff. Required exposure precautions always lead their daypart. Treat transport availability and cost as unknown. If a conditional alternative does not suit the profile, keep the usual commute. Prioritizing the usual commute ID prioritizes the selected commute slot. Return only the IDs in the schema." },
          { role: "user", content: JSON.stringify({
            profile: { householdSize, children, olderAdults, commute, activity, budget, exhaustFan, purifier },
            forecastStatus: forecast?.status ?? "unavailable",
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
    if (!response.ok) return undefined;
    const result = groqResponse.parse(await readUpstreamJson(response));
    const selection = options.schema.parse(JSON.parse(result.choices[0].message.content));
    return applyPersonalization(actions, options, selection);
  } catch {
    return undefined;
  }
}
