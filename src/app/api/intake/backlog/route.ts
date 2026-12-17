import { listConfirmationBacklog } from "@/lib/intake/service";
import { allowIntakeRequest, clientIp, rateLimitResponse } from "@/lib/intake/rate-limit";

export async function GET(request: Request) {
  if (!allowIntakeRequest(`backlog:${clientIp(request)}`, 30)) return rateLimitResponse();
  try {
    const workspaceId = new URL(request.url).searchParams.get("workspaceId") ?? "";
    const result = await listConfirmationBacklog(workspaceId);
    if (!result.ok) return Response.json({ error: result.error }, { status: result.status });
    return Response.json({ unassigned: result.unassigned, sprints: result.sprints });
  } catch {
    return Response.json({ error: "The backlog could not be loaded." }, { status: 500 });
  }
}
