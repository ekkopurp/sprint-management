import { listIntakeWorkspaces } from "@/lib/intake/service";
import { allowIntakeRequest, clientIp, rateLimitResponse } from "@/lib/intake/rate-limit";

export async function GET(request: Request) {
  if (!allowIntakeRequest(`workspaces:${clientIp(request)}`, 60)) return rateLimitResponse();
  try {
    const result = await listIntakeWorkspaces();
    if (!result.ok) return Response.json({ error: result.error }, { status: result.status });
    return Response.json({ workspaces: result.workspaces });
  } catch {
    return Response.json({ error: "Workspaces could not be loaded." }, { status: 500 });
  }
}
