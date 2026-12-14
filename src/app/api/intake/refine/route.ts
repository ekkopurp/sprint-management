import { refineTicketDraft } from "@/lib/intake/refine";
import { allowIntakeRequest, clientIp, rateLimitResponse } from "@/lib/intake/rate-limit";
import { isTicketType } from "@/lib/tickets/options";

export async function POST(request: Request) {
  if (!allowIntakeRequest(`refine:${clientIp(request)}`, 20)) return rateLimitResponse();
  try {
    const body = (await request.json()) as {
      title?: string;
      ticketType?: string;
      description?: string;
      attachmentCount?: number;
    };
    const description = String(body.description ?? "").slice(0, 20000);
    if (!description.trim()) {
      return Response.json({ error: "Describe the work before refining it." }, { status: 400 });
    }
    const ticketType = String(body.ticketType ?? "");
    const result = await refineTicketDraft({
      title: String(body.title ?? "").slice(0, 200),
      ticketType: isTicketType(ticketType) ? ticketType : "task",
      description,
      attachmentCount: Math.max(0, Number(body.attachmentCount) || 0),
    });
    return Response.json(result);
  } catch {
    return Response.json({ error: "The draft could not be refined." }, { status: 500 });
  }
}
