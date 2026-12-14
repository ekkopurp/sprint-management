import { addTicketAddendum } from "@/lib/intake/service";
import { allowIntakeRequest, clientIp, rateLimitResponse } from "@/lib/intake/rate-limit";

export async function POST(
  request: Request,
  context: { params: Promise<{ ticketId: string }> },
) {
  if (!allowIntakeRequest(`addendum:${clientIp(request)}`, 15)) return rateLimitResponse();
  try {
    const { ticketId } = await context.params;
    const body = (await request.json()) as {
      workspaceId?: string;
      submitterName?: string;
      submitterEmail?: string;
      body?: string;
    };
    const result = await addTicketAddendum({
      ticketId,
      workspaceId: String(body.workspaceId ?? ""),
      submitterName: String(body.submitterName ?? ""),
      submitterEmail: String(body.submitterEmail ?? ""),
      body: String(body.body ?? ""),
    });
    if (!result.ok) return Response.json({ error: result.error }, { status: result.status });
    return Response.json({ requestCount: result.requestCount });
  } catch {
    return Response.json({ error: "The addendum could not be saved." }, { status: 500 });
  }
}
