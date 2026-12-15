import { searchSimilarTickets } from "@/lib/intake/service";
import { allowIntakeRequest, clientIp, rateLimitResponse } from "@/lib/intake/rate-limit";

export async function POST(request: Request) {
  if (!allowIntakeRequest(`similar:${clientIp(request)}`, 60)) return rateLimitResponse();
  try {
    const body = (await request.json()) as {
      workspaceId?: string;
      title?: string;
      description?: string;
      epicId?: string;
    };
    const result = await searchSimilarTickets({
      workspaceId: String(body.workspaceId ?? ""),
      title: String(body.title ?? "").slice(0, 200),
      description: String(body.description ?? "").slice(0, 20000),
      epicId: String(body.epicId ?? "").slice(0, 80),
    });
    if (!result.ok) return Response.json({ error: result.error }, { status: result.status });
    return Response.json({ tickets: result.tickets, epicTickets: result.epicTickets });
  } catch {
    return Response.json({ error: "Similar tickets could not be searched." }, { status: 500 });
  }
}
