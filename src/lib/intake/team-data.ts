import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

export type IntakeAddendum = {
  id: string;
  submitter_name: string;
  body: string;
  created_at: string;
};

export type IntakeAttachment = {
  id: string;
  file_name: string;
  mime_type: string;
  url: string | null;
};

export type IntakeTicketDetails = {
  addendums: IntakeAddendum[];
  attachments: IntakeAttachment[];
  subscriberCount: number;
  upvoteCount: number;
};

export async function loadIntakeTicketDetails(ticketId: string): Promise<IntakeTicketDetails> {
  const empty: IntakeTicketDetails = {
    addendums: [],
    attachments: [],
    subscriberCount: 0,
    upvoteCount: 0,
  };
  try {
    const supabase = await createClient();
    const [addendums, attachments, subscribers, upvotes] = await Promise.all([
      supabase
        .from("ticket_addendums")
        .select("id, submitter_name, body, created_at")
        .eq("ticket_id", ticketId)
        .order("created_at", { ascending: true }),
      supabase
        .from("ticket_attachments")
        .select("id, file_name, mime_type, storage_path")
        .eq("ticket_id", ticketId)
        .eq("in_gallery", true)
        .order("created_at", { ascending: true }),
      supabase
        .from("ticket_subscribers")
        .select("email", { count: "exact", head: true })
        .eq("ticket_id", ticketId),
      supabase
        .from("ticket_upvotes")
        .select("email", { count: "exact", head: true })
        .eq("ticket_id", ticketId),
    ]);

    const signed: IntakeAttachment[] = [];
    const admin = createAdminClient();
    for (const row of attachments.data ?? []) {
      const { data } = await admin.storage
        .from("ticket-attachments")
        .createSignedUrl(row.storage_path as string, 60 * 10);
      signed.push({
        id: row.id as string,
        file_name: row.file_name as string,
        mime_type: row.mime_type as string,
        url: data?.signedUrl ?? null,
      });
    }

    return {
      addendums: (addendums.data ?? []) as IntakeAddendum[],
      attachments: signed,
      subscriberCount: subscribers.count ?? 0,
      upvoteCount: upvotes.count ?? 0,
    };
  } catch {
    return empty;
  }
}
