import { z } from "zod";
import { searchPlaces } from "@/lib/air-quality";
import { errorResponse, limitRequest } from "@/lib/api";

const querySchema = z.string().trim().min(2).max(70).regex(/^[\p{L}\p{M}\p{N} .,'’()\-]+$/u);

export async function GET(request: Request) {
  const limited = limitRequest(request, "locations", 30, 160);
  if (limited) return limited;
  const query = querySchema.safeParse(new URL(request.url).searchParams.get("q"));
  if (!query.success) return errorResponse("Enter a city name between 2 and 70 characters.", 400);
  try {
    return Response.json({ places: await searchPlaces(query.data) }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return errorResponse("City search is unavailable right now. Please try again.", 503);
  }
}
