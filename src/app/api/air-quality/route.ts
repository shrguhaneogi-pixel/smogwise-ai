import { z } from "zod";
import { getForecast } from "@/lib/air-quality";
import { errorResponse, limitRequest } from "@/lib/api";

const coordinate = z.string().min(1).max(30).regex(/^-?\d+(?:\.\d+)?$/).transform(Number);
const coordinates = z.object({
  latitude: coordinate.pipe(z.number().min(-90).max(90)),
  longitude: coordinate.pipe(z.number().min(-180).max(180)),
});

export async function GET(request: Request) {
  const limited = limitRequest(request, "forecast", 30, 200);
  if (limited) return limited;
  const params = new URL(request.url).searchParams;
  const result = coordinates.safeParse({ latitude: params.get("latitude"), longitude: params.get("longitude") });
  if (!result.success) return errorResponse("Choose a valid city.", 400);
  try {
    return Response.json(await getForecast(result.data), { headers: { "Cache-Control": "no-store" } });
  } catch {
    return errorResponse("The air quality forecast is temporarily unavailable.", 503);
  }
}
