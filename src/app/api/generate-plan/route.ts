import { getForecast } from "@/lib/air-quality";
import { personalize } from "@/lib/ai-service";
import { assertJsonPostRequest, errorResponse, limitRequest, readJson, RequestError } from "@/lib/api";
import { DEMO_FORECAST } from "@/lib/forecast";
import { buildPlan, selectActions } from "@/lib/recommendation-engine";
import { plannerRequestSchema } from "@/lib/schemas";

export const maxDuration = 20;

export async function POST(request: Request) {
  try {
    assertJsonPostRequest(request);
    const limited = limitRequest(request, "plan", 8, 25);
    if (limited) return limited;

    const parsed = plannerRequestSchema.safeParse(await readJson(request));
    if (!parsed.success) return errorResponse("Check your city and lifestyle profile.", 400);
    const { place, profile, mode } = parsed.data;
    const forecast = mode === "demo" ? DEMO_FORECAST : await getForecast(place).catch(() => null);
    const now = Math.floor(Date.now() / 1000);
    const actions = selectActions(profile, forecast, now);
    const personalization = mode === "live" ? await personalize(profile, forecast, actions) : undefined;
    const plan = buildPlan(personalization?.actions ?? actions, forecast, personalization?.note);
    return Response.json({ plan, forecast }, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    if (error instanceof RequestError) return errorResponse(error.message, error.status);
    return errorResponse("The plan could not be generated. Please try again.", 500);
  }
}
