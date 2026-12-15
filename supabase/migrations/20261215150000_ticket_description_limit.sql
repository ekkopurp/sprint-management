-- Ticket descriptions can hold a long write-up. Pasted screenshots are stored
-- as attachments, but the HTML that points at them still lives on the ticket.
-- Safe to run more than once.

alter table public.tickets drop constraint if exists tickets_description_length;
alter table public.tickets
  add constraint tickets_description_length
  check (description is null or char_length(description) <= 200000);
