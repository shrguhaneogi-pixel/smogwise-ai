import { z } from "zod";
import { PLAN_NOTES, type Candidate, type PlanFocus } from "./recommendation-engine";
import type { Forecast, Profile } from "./schemas";

const groqResponse = z.object({
  choices: z.array(z.object({
    finish_reason: z.literal("stop"),
    message: z.object({ content: z.string().max(1800) }),
  })).length(1),
});
const focusOptions = Object.keys(PLAN_NOTES) as PlanFocus[];

export async function personalize(profile: Profile, forecast: Forecast | null, actions: Candidate[]) {
  const apiKey = process.env.GROQ_API_KEY?.trim();
  if (!apiKey) return undefined;

  const variants = Object.fromEntries(actions.map(({ variants }, index) => [`action_${index}`, {
    type: "integer", enum: variants.map((_, position) => position),
  }]));
  const names = Object.keys(variants);
  const selectionSchema = z.strictObject({
    focus: z.enum(focusOptions),
    ...Object.fromEntries(actions.map(({ variants }, index) => [
      `action_${index}`, z.number().int().min(0).max(variants.length - 1),
    ])),
  });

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
          { role: "system", content: "Personalize a clean-air routine by selecting one approved wording option for each action and one approved intro focus. Favor options that fit the household, commute, activity and budget. All timing, facts, why and impact text are fixed. Return the focus key and zero-based option indexes only." },
          { role: "user", content: JSON.stringify({
            profile, forecastStatus: forecast?.status ?? "unavailable", focusOptions: PLAN_NOTES,
            actions: actions.map(({ period, when, why, variants }, index) => ({ key: names[index], period, when, why, variants })),
          }) },
        ],
        response_format: {
          type: "json_schema",
          json_schema: {
            name: "clean_air_plan_personalization", strict: true,
            schema: {
              type: "object", additionalProperties: false,
              required: ["focus", ...names],
              properties: { focus: { type: "string", enum: focusOptions }, ...variants },
            },
          },
        },
      }),
    });
    if (!response.ok) return undefined;
    const result = groqResponse.parse(await response.json());
    const parsed = selectionSchema.parse(JSON.parse(result.choices[0].message.content));
    const selections = parsed as Record<string, string | number>;
    return { focus: parsed.focus, choices: names.map((name) => Number(selections[name])) };
  } catch {
    return undefined;
  }
}
