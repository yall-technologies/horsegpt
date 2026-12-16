-- Suggestions box on every area page: members post a suggestion, others vote up or down (one vote each, can change).
-- Everything is free. Undo: web/supabase/undo/UNDO_20261217304000_horsegpt_area_suggestions.sql
create table horsegpt.area_suggestions (
  id uuid primary key default gen_random_uuid(),
  area text not null check (char_length(area) between 1 and 40),
  author_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 3 and 500),
  created_at timestamptz not null default now()
);
create index area_suggestions_area_idx on horsegpt.area_suggestions (area, created_at desc);

create table horsegpt.area_suggestion_votes (
  suggestion_id uuid not null references horsegpt.area_suggestions (id) on delete cascade,
  voter_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  value smallint not null check (value in (-1, 1)),
  updated_at timestamptz not null default now(),
  primary key (suggestion_id, voter_id)
);

alter table horsegpt.area_suggestions enable row level security;
alter table horsegpt.area_suggestions force row level security;
alter table horsegpt.area_suggestion_votes enable row level security;
alter table horsegpt.area_suggestion_votes force row level security;

-- Members read all suggestions; write only their own. Votes: each member sees and changes only their own vote.
create policy area_suggestions_read on horsegpt.area_suggestions for select to authenticated using (horsegpt.is_member());
create policy area_suggestions_insert on horsegpt.area_suggestions for insert to authenticated
  with check (author_id = (select auth.uid()) and horsegpt.is_member());
create policy area_suggestions_delete on horsegpt.area_suggestions for delete to authenticated
  using (author_id = (select auth.uid()));
create policy area_votes_own on horsegpt.area_suggestion_votes for all to authenticated
  using (voter_id = (select auth.uid()))
  with check (voter_id = (select auth.uid()) and horsegpt.is_member());

grant select, insert, delete on horsegpt.area_suggestions to authenticated;
grant select, insert, update, delete on horsegpt.area_suggestion_votes to authenticated;

-- The list with scores, the caller's own vote, and the author's name. Runs with the caller's rights for reading suggestions.
create or replace function horsegpt.area_suggestion_list(p_area text)
returns table (id uuid, body text, author_name text, mine boolean, score int, my_vote int, created_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select s.id, s.body, horsegpt.display_name(s.author_id), s.author_id = (select auth.uid()),
         coalesce((select sum(v.value)::int from horsegpt.area_suggestion_votes v where v.suggestion_id = s.id), 0),
         coalesce((select v.value::int from horsegpt.area_suggestion_votes v where v.suggestion_id = s.id and v.voter_id = (select auth.uid())), 0),
         s.created_at
  from horsegpt.area_suggestions s
  where horsegpt.is_member() and s.area = p_area and not horsegpt.blocked_either(s.author_id)
  order by 5 desc, s.created_at desc
  limit 100;
$$;
revoke all on function horsegpt.area_suggestion_list(text) from public, anon;
grant execute on function horsegpt.area_suggestion_list(text) to authenticated;
