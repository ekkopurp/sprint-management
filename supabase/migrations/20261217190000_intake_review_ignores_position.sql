-- Reordering a backlog list rewrites position on every ticket that shared a
-- position. That is not a review. Only a real edit, sprint move, archive, or
-- assignee change should clear "Needs review".

create or replace function public.mark_intake_ticket_reviewed()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is not null
     and old.source = 'intake'
     and old.reviewed_at is null
     and new.reviewed_at is null
     and (
       new.title is distinct from old.title
       or new.description is distinct from old.description
       or new.ticket_type is distinct from old.ticket_type
       or new.priority is distinct from old.priority
       or new.size is distinct from old.size
       or new.points is distinct from old.points
       or new.stage_id is distinct from old.stage_id
       or new.sprint_id is distinct from old.sprint_id
       or new.epic_id is distinct from old.epic_id
       or new.assignee_id is distinct from old.assignee_id
       or new.archived_at is distinct from old.archived_at
     )
  then
    new.reviewed_at := now();
  end if;
  return new;
end;
$$;

revoke all on function public.mark_intake_ticket_reviewed() from public, anon, authenticated;
