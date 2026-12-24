-- Keeps the words people searched for when nothing was found, so staff can see what our horse data is missing, week by week.
-- Holds words and a count, never who searched. Additive. Undo: supabase/undo/UNDO_20261224110000_horsegpt_empty_searches.sql
create table if not exists horsegpt.empty_searches (
  id uuid primary key default gen_random_uuid(),
  week_start date not null,
  place text not null check (place in ('search', 'people', 'events', 'directory', 'market')),
  words text not null check (char_length(words) between 2 and 80),
  members integer not null default 1 check (members > 0),
  last_at timestamptz not null default now(),
  outcome text check (outcome in ('added', 'not_needed')),
  handled_at timestamptz,
  unique (week_start, place, words)
);
create index if not exists idx_empty_searches_open on horsegpt.empty_searches (week_start) where outcome is null;
alter table horsegpt.empty_searches enable row level security;
alter table horsegpt.empty_searches force row level security;
revoke all on horsegpt.empty_searches from public, anon, authenticated;
comment on table horsegpt.empty_searches is 'Searches that found nothing, one row per words, place and week. Says how many members, never which ones.';

insert into horsegpt.system_settings (key, value, is_public, owner_only, description, value_kind, min_value, max_value, max_length, nullable, label, category, unit) values
  ('empty_search_member_max', '40'::jsonb, false, false, 'How many searches that found nothing are kept per member a day. More than this are not counted. 0 stops the list.', 'integer', 0, 500, null, false, 'Empty searches kept per member a day', 'Search', 'searches')
on conflict (key) do nothing;
insert into horsegpt.setting_definitions (key, app_id, category, value_type, bounds_json, unit, label, help_text, risk_level)
select s.key, 'admin-support', s.category, s.value_kind, jsonb_build_object('min', s.min_value, 'max', s.max_value), s.unit, s.label, s.description, 'low'
  from horsegpt.system_settings s where s.key = 'empty_search_member_max'
on conflict (key) do nothing;

-- One member counts once a day for the same words. Emails and long numbers (phones, chips, papers) are never kept.
-- Staff trying a search from the list don't raise its count or open it again.
create or replace function horsegpt.empty_search_note(p_place text, p_words text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_me uuid := (select auth.uid());
  v_words text := left(lower(btrim(regexp_replace(coalesce(p_words, ''), '\s+', ' ', 'g'))), 80);
  v_week date := date_trunc('week', now())::date;
begin
  if v_me is null or not horsegpt.is_member() then return; end if;
  if char_length(v_words) < 2 or v_words like '%@%' or char_length(regexp_replace(v_words, '\D', '', 'g')) >= 7 then return; end if;
  if p_place is null or p_place not in ('search', 'people', 'events', 'directory', 'market') then return; end if;
  if not horsegpt_lockbox.rate_ok('empty_search_words', v_me || '|' || p_place || '|' || v_words, 1, interval '1 day') then return; end if;
  if not horsegpt_lockbox.rate_ok('empty_search', v_me::text, coalesce(horsegpt.setting_int('empty_search_member_max'), 0), interval '1 day') then return; end if;
  insert into horsegpt.empty_searches (week_start, place, words) values (v_week, p_place, v_words)
  on conflict (week_start, place, words) do update set members = horsegpt.empty_searches.members + 1, last_at = now(), outcome = null, handled_at = null
   where not horsegpt.is_admin();
end $$;

-- What is still open over the last weeks, most asked first. "weeks" counts how many weeks the same words came back.
create or replace function horsegpt.admin_empty_searches(p_weeks integer default 4, p_limit integer default 50)
returns table (words text, place text, members bigint, this_week bigint, weeks bigint, last_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not horsegpt.is_admin() then raise exception 'HG_ADMIN_ONLY' using errcode = '42501'; end if;
  return query
    select e.words, e.place, sum(e.members)::bigint,
           coalesce(sum(e.members) filter (where e.week_start = date_trunc('week', now())::date), 0)::bigint,
           count(*)::bigint, max(e.last_at)
      from horsegpt.empty_searches e
     where e.outcome is null and e.week_start > date_trunc('week', now())::date - 7 * least(greatest(p_weeks, 1), 52)
     group by e.words, e.place
     order by 3 desc, 6 desc
     limit least(greatest(p_limit, 1), 200);
end $$;

-- Closes every open week for these words. If people keep searching for them, they come back the next time.
create or replace function horsegpt.admin_empty_search_close(p_place text, p_words text, p_outcome text, p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_n integer;
begin
  if not horsegpt.is_admin() then raise exception 'HG_ADMIN_ONLY' using errcode = '42501'; end if;
  if p_outcome is null or p_outcome not in ('added', 'not_needed') then raise exception 'HG_BAD_OUTCOME' using errcode = '22023'; end if;
  if char_length(btrim(coalesce(p_reason, ''))) = 0 then raise exception 'HG_REASON_NEEDED' using errcode = '22023'; end if;
  update horsegpt.empty_searches set outcome = p_outcome, handled_at = now()
   where place = p_place and words = p_words and outcome is null;
  get diagnostics v_n = row_count;
  if v_n = 0 then raise exception 'HG_NOT_OPEN' using errcode = 'P0002'; end if;
  perform horsegpt.audit_write('empty_search_close', 'empty_search', p_place || ': ' || p_words, null, jsonb_build_object('outcome', p_outcome, 'weeks', v_n), p_reason);
end $$;

revoke all on function horsegpt.empty_search_note(text, text), horsegpt.admin_empty_searches(integer, integer), horsegpt.admin_empty_search_close(text, text, text, text) from public, anon, authenticated;
grant execute on function horsegpt.empty_search_note(text, text), horsegpt.admin_empty_searches(integer, integer), horsegpt.admin_empty_search_close(text, text, text, text) to authenticated;

insert into core.node_sources
  (home_table, id_column, key_columns, entity_type, kind, kind_column, label_column, owner_column, owner_relation, private_links, on_demand, description)
values ('empty_searches', 'id', '{id}', 'document_artifact', 'empty_search', null, null, null, 'belongs_to', true, true, 'Words nobody found anything for, one per week, made a node when first looked up')
on conflict (home_table) do nothing;
drop trigger if exists empty_searches_node on horsegpt.empty_searches;
create trigger empty_searches_node after delete on horsegpt.empty_searches for each row execute function core.sync_node_trigger();
