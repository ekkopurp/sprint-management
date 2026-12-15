import { createAdminClient } from "@/lib/supabase/admin";

type EventRow = {
  id: string;
  ticket_id: string;
  event_type: "active_sprint" | "done";
};

function mailConfigured(): boolean {
  return Boolean(process.env.RESEND_API_KEY?.trim() && process.env.INTAKE_FROM_EMAIL?.trim());
}

async function sendResendEmail(to: string, subject: string, text: string): Promise<void> {
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: process.env.INTAKE_FROM_EMAIL,
      to: [to],
      subject,
      text,
    }),
  });
  if (!response.ok) {
    const detail = await response.text();
    throw new Error(detail.slice(0, 300) || `Email send failed (${response.status}).`);
  }
}

function messageFor(
  eventType: EventRow["event_type"],
  ticket: { number: number; title: string },
): { subject: string; text: string } {
  if (eventType === "done") {
    return {
      subject: `Ticket #${ticket.number} is done: ${ticket.title}`,
      text: `Ticket #${ticket.number} "${ticket.title}" has moved to Done. You are receiving this because you submitted or supported this request.`,
    };
  }
  return {
    subject: `Ticket #${ticket.number} is in an active sprint: ${ticket.title}`,
    text: `Ticket #${ticket.number} "${ticket.title}" has moved into an active sprint. You are receiving this because you submitted or supported this request.`,
  };
}

/**
 * Send queued status emails. When mail is not configured, deliveries stay queued
 * and the ticket action still succeeds.
 */
export async function flushTicketNotifications(): Promise<void> {
  try {
    const admin = createAdminClient();
    const { data: events, error } = await admin
      .from("ticket_notification_events")
      .select("id, ticket_id, event_type")
      .is("sent_at", null)
      .order("created_at", { ascending: true })
      .limit(50);
    if (error || !events?.length) return;

    const configured = mailConfigured();

    for (const event of events as EventRow[]) {
      const { data: ticket } = await admin
        .from("tickets")
        .select("number, title")
        .eq("id", event.ticket_id)
        .maybeSingle();
      if (!ticket) {
        await admin
          .from("ticket_notification_events")
          .update({ sent_at: new Date().toISOString() })
          .eq("id", event.id);
        continue;
      }

      const { data: subscribers } = await admin
        .from("ticket_subscribers")
        .select("email")
        .eq("ticket_id", event.ticket_id);
      const emails = [...new Set((subscribers ?? []).map((row) => String(row.email)))];
      const { subject, text } = messageFor(event.event_type, {
        number: ticket.number as number,
        title: ticket.title as string,
      });

      let allDone = true;
      for (const email of emails) {
        const { data: existing } = await admin
          .from("ticket_notification_deliveries")
          .select("status")
          .eq("event_id", event.id)
          .eq("email", email)
          .maybeSingle();

        if (existing?.status === "sent") continue;

        if (!configured) {
          await admin.from("ticket_notification_deliveries").upsert({
            event_id: event.id,
            email,
            status: "queued",
            detail: "Mail provider is not configured.",
            updated_at: new Date().toISOString(),
          });
          allDone = false;
          continue;
        }

        try {
          await sendResendEmail(email, subject, text);
          await admin.from("ticket_notification_deliveries").upsert({
            event_id: event.id,
            email,
            status: "sent",
            detail: null,
            updated_at: new Date().toISOString(),
          });
        } catch (err) {
          allDone = false;
          await admin.from("ticket_notification_deliveries").upsert({
            event_id: event.id,
            email,
            status: "failed",
            detail: err instanceof Error ? err.message.slice(0, 300) : "Send failed.",
            updated_at: new Date().toISOString(),
          });
        }
      }

      if (configured && allDone) {
        await admin
          .from("ticket_notification_events")
          .update({ sent_at: new Date().toISOString() })
          .eq("id", event.id);
      }
    }
  } catch {
    // Notification delivery must not fail the ticket action that triggered it.
  }
}
