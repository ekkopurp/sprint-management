import { upvoteTicket } from "@/lib/intake/service";
import { allowIntakeRequest, clientIp, rateLimitResponse } from "@/lib/intake/rate-limit";

export async function POST(
  request: Request,
  context: { params: Promise<{ ticketId: string }> },
) {
  if (!allowIntakeRequest(`upvote:${clientIp(request)}`, 15)) return rateLimitResponse();
  try {
    const { ticketId } = await context.params;
    const body = (await request.json()) as {
      workspaceId?: string;
      submitterName?: string;
      submitterEmail?: string;
    };
    const result = await upvoteTicket({
      ticketId,
      workspaceId: String(body.workspaceId ?? ""),
      submitterName: String(body.submitterName ?? ""),
      submitterEmail: String(body.submitterEmail ?? ""),
    });
    if (!result.ok) return Response.json({ error: result.error }, { status: result.status });
    return Response.json({
      requestCount: result.requestCount,
      alreadyUpvoted: result.alreadyUpvoted,
    });
  } catch {
    return Response.json({ error: "The upvote could not be saved." }, { status: 500 });
  }
}
