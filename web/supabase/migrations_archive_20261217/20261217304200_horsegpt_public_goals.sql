-- Public goals / training programs: a member can share a goal publicly, others browse them and copy one to their own goals.
-- The copy is the copier's own goal (own logs, own streak) and credits the author. Everything is free.
-- Undo: web/supabase/undo/UNDO_20261217304200_horsegpt_public_goals.sql
alter table horsegpt.goals add column if not exists is_public boolean not null default false;
alter table horsegpt.goals add column if not exists about text check (about is null or char_length(about) <= 500);
alter table horsegpt.goals add column if not exists copied_from uuid references horsegpt.goals (id) on delete set null;
alter table horsegpt.goals add column if not exists copied_from_name text;
create index if not exists goals_public_idx on horsegpt.goals (created_at desc) where is_public and archived_at is null;
-- (goals keeps its existing "own rows only" row security; public goals are read only through the two functions below.)

create or replace function horsegpt.goal_set_public(p_goal uuid, p_public boolean, p_about text default null)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  update horsegpt.goals set is_public = coalesce(p_public, false), about = nullif(left(btrim(coalesce(p_about, '')), 500), '')
  where id = p_goal and user_id = (select auth.uid());
  if not found then raise exception 'HG_NOT_YOURS'; end if;
end $$;

create or replace function horsegpt.public_goal_list(p_q text default null)
returns table (id uuid, title text, counts text, target int, period text, source text, about text, author_name text,
               copies int, mine boolean, i_copied boolean, created_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select g.id, g.title, g.counts, g.target, g.period, g.source, g.about, horsegpt.display_name(g.user_id),
         (select count(*)::int from horsegpt.goals c where c.copied_from = g.id),
         g.user_id = (select auth.uid()),
         exists (select 1 from horsegpt.goals c where c.copied_from = g.id and c.user_id = (select auth.uid())),
         g.created_at
  from horsegpt.goals g
  where horsegpt.is_member() and g.is_public and g.archived_at is null and not horsegpt.blocked_either(g.user_id)
    and (p_q is null or char_length(btrim(p_q)) < 2 or position(lower(btrim(p_q)) in lower(g.title || ' ' || coalesce(g.about, ''))) > 0)
  order by 9 desc, g.created_at desc
  limit 60;
$$;

create or replace function horsegpt.goal_copy(p_goal uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); g horsegpt.goals; v_new uuid;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  select * into g from horsegpt.goals where id = p_goal and is_public and archived_at is null;
  if not found or horsegpt.blocked_either(g.user_id) then raise exception 'HG_NOT_FOUND'; end if;
  select id into v_new from horsegpt.goals where user_id = v_me and copied_from = p_goal limit 1;
  if v_new is not null then return v_new; end if;
  if (select count(*) from horsegpt.goals where user_id = v_me and archived_at is null) >= 100 then raise exception 'HG_TOO_MANY'; end if;
  insert into horsegpt.goals (user_id, title, counts, target, period, source, starts_on, copied_from, copied_from_name)
  values (v_me, g.title, g.counts, g.target, g.period, g.source, current_date, g.id, horsegpt.display_name(g.user_id))
  returning id into v_new;
  return v_new;
end $$;

revoke all on function horsegpt.goal_set_public(uuid, boolean, text), horsegpt.public_goal_list(text), horsegpt.goal_copy(uuid) from public, anon;
grant execute on function horsegpt.goal_set_public(uuid, boolean, text), horsegpt.public_goal_list(text), horsegpt.goal_copy(uuid) to authenticated;
