import { listIntakeEpics } from "@/lib/intake/service";
import { allowIntakeRequest, clientIp, rateLimitResponse } from "@/lib/intake/rate-limit";

export async function GET(request: Request) {
  if (!allowIntakeRequest(`epics:${clientIp(request)}`, 60)) return rateLimitResponse();
  try {
    const workspaceId = new URL(request.url).searchParams.get("workspaceId") ?? "";
    const result = await listIntakeEpics(workspaceId);
    if (!result.ok) return Response.json({ error: result.error }, { status: result.status });
    return Response.json({ epics: result.epics });
  } catch {
    return Response.json({ error: "Epics could not be loaded." }, { status: 500 });
  }
}
