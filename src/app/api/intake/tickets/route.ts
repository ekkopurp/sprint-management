import { createIntakeTicket } from "@/lib/intake/service";
import { allowIntakeRequest, clientIp, rateLimitResponse } from "@/lib/intake/rate-limit";

export async function POST(request: Request) {
  if (!allowIntakeRequest(`create:${clientIp(request)}`, 10)) return rateLimitResponse();
  try {
    const form = await request.formData();
    const result = await createIntakeTicket(form);
    if (!result.ok) {
      return Response.json(
        { error: result.error, errors: result.errors ?? {} },
        { status: result.status },
      );
    }
    return Response.json({ number: result.number, title: result.title });
  } catch {
    return Response.json({ error: "The ticket could not be created." }, { status: 500 });
  }
}
