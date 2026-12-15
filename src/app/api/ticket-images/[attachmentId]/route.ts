import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { isUuid } from "@/lib/tickets/options";

/** Streams a private ticket image for workspace members. */
export async function GET(
  _request: Request,
  context: { params: Promise<{ attachmentId: string }> },
) {
  const { attachmentId } = await context.params;
  if (!isUuid(attachmentId)) return new NextResponse("Not found", { status: 404 });

  const supabase = await createClient();
  const { data: row } = await supabase
    .from("ticket_attachments")
    .select("storage_path, mime_type")
    .eq("id", attachmentId)
    .maybeSingle();

  const mime = typeof row?.mime_type === "string" ? row.mime_type : "";
  const path = typeof row?.storage_path === "string" ? row.storage_path : "";
  if (!path || !mime.startsWith("image/")) {
    return new NextResponse("Not found", { status: 404 });
  }

  try {
    const admin = createAdminClient();
    const { data, error } = await admin.storage.from("ticket-attachments").download(path);
    if (error || !data) return new NextResponse("Not found", { status: 404 });
    const bytes = await data.arrayBuffer();
    return new NextResponse(bytes, {
      headers: {
        "Content-Type": mime,
        "Cache-Control": "private, max-age=300",
      },
    });
  } catch {
    return new NextResponse("Not found", { status: 404 });
  }
}
