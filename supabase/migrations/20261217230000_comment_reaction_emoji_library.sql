-- The reaction picker now offers a larger emoji set. The database still rejects
-- empty, huge, or markup-looking values. The app allowlist is the list people
-- can actually pick; this check only keeps a bad value out of the column.
alter table public.comment_reactions
  drop constraint if exists comment_reactions_emoji_allowed;

alter table public.comment_reactions
  add constraint comment_reactions_emoji_allowed check (
    char_length(emoji) between 1 and 16
    and btrim(emoji) = emoji
    and emoji !~ '[[:cntrl:]]'
    and position('<' in emoji) = 0
  );
