-- A public status page: what is broken now, what was fixed lately, written by staff in plain words (SAAS-138).
-- Adds two tables, two settings and two functions. Changes no saved row. Nobody's name is ever shown.
-- Undo: supabase/undo/UNDO_20261224194000_horsegpt_status_page.sql
create table if not exists horsegpt.status_notices (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 5 and 120),
  parts text[] not null check (cardinality(parts) between 1 and 20),
  started_at timestamptz not null default now(),
  fixed_at timestamptz,
  created_by uuid references horsegpt.accounts (user_id) on delete set null
);
create table if not exists horsegpt.status_updates (
  id uuid primary key default gen_random_uuid(),
  notice_id uuid not null references horsegpt.status_notices (id) on delete cascade,
  state text not null check (state in ('looking', 'found', 'watching', 'fixed')),
  body text not null check (char_length(body) between 5 and 500),
  created_at timestamptz not null default clock_timestamp(),
  created_by uuid references horsegpt.accounts (user_id) on delete set null
);
create index if not exists status_updates_notice on horsegpt.status_updates (notice_id, created_at desc);
create index if not exists status_notices_fixed on horsegpt.status_notices (fixed_at);
create index if not exists status_notices_by on horsegpt.status_notices (created_by);
create index if not exists status_updates_by on horsegpt.status_updates (created_by);
alter table horsegpt.status_notices enable row level security;
alter table horsegpt.status_notices force row level security;
alter table horsegpt.status_updates enable row level security;
alter table horsegpt.status_updates force row level security;
revoke all on horsegpt.status_notices, horsegpt.status_updates from public, anon, authenticated;
comment on table horsegpt.status_notices is 'Problems shown on the public status page. Read only through status_board(), which never says who wrote them.';
comment on table horsegpt.status_updates is 'What staff wrote about each problem, newest first on the public status page.';

insert into horsegpt.system_settings (key, value, is_public, owner_only, description, value_kind, min_value, max_value, max_length, nullable, label, category, unit) values
  ('status_parts', '"Website,Sign-in,Horses and results,AI chat,Photos and files,Messages,Payments"'::jsonb, false, false, 'The parts of the app staff can pick when they post a problem on the status page, separated by commas.', 'text', null, null, 400, false, 'Parts on the status page', 'Status page', null),
  ('status_history_days', '90'::jsonb, false, false, 'How many days a fixed problem stays on the public status page.', 'integer', 1, 365, null, false, 'Days of history shown', 'Status page', 'days')
on conflict (key) do nothing;
insert into horsegpt.setting_definitions (key, app_id, category, value_type, bounds_json, unit, label, help_text, risk_level)
select s.key, 'trust-safety', s.category, s.value_kind,
       jsonb_strip_nulls(jsonb_build_object('min', s.min_value, 'max', s.max_value, 'max_length', s.max_length)), s.unit, s.label, s.description, 'low'
  from horsegpt.system_settings s where s.key in ('status_parts', 'status_history_days')
on conflict (key) do nothing;

-- Anyone can read this, signed in or not: problems, never people.
create or replace function horsegpt.status_board()
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'parts', (select coalesce(jsonb_agg(btrim(x) order by n), '[]') from unnest(string_to_array(coalesce(horsegpt.setting('status_parts') #>> '{}', ''), ',')) with ordinality u(x, n) where btrim(x) <> ''),
    'days', coalesce(horsegpt.setting_int('status_history_days'), 90),
    'notices', (select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'title', s.title, 'parts', s.parts, 'started_at', s.started_at, 'fixed_at', s.fixed_at,
        'updates', (select coalesce(jsonb_agg(jsonb_build_object('state', u.state, 'body', u.body, 'at', u.created_at) order by u.created_at desc), '[]')
          from horsegpt.status_updates u where u.notice_id = s.id)) order by s.fixed_at is not null, s.started_at desc), '[]')
      from horsegpt.status_notices s
     where s.fixed_at is null or s.fixed_at > now() - make_interval(days => coalesce(horsegpt.setting_int('status_history_days'), 90))))
$$;

-- Staff post a new problem (no p_notice) or add an update to one. Marking it fixed closes it; any later update opens it again.
create or replace function horsegpt.admin_status_post(p_notice uuid, p_title text, p_parts text[], p_state text, p_body text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_id uuid := p_notice; v_me uuid := (select auth.uid()); v_body text := btrim(coalesce(p_body, ''));
begin
  if not horsegpt.is_admin() then raise exception 'Admins only' using errcode = '42501'; end if;
  if char_length(v_body) < greatest(5, horsegpt.audit_reason_min()) then raise exception 'HG_BAD_VALUE: say what is happening' using errcode = '22023'; end if;
  if v_id is null then
    if p_parts is null or cardinality(p_parts) = 0 or not p_parts <@ (select array_agg(btrim(x)) from unnest(string_to_array(horsegpt.setting('status_parts') #>> '{}', ',')) x) then
      raise exception 'HG_BAD_VALUE: pick a part' using errcode = '22023';
    end if;
    insert into horsegpt.status_notices (title, parts, fixed_at, created_by)
    values (btrim(p_title), p_parts, case when p_state = 'fixed' then now() end, v_me) returning id into v_id;
  else
    update horsegpt.status_notices set fixed_at = case when p_state = 'fixed' then now() end where id = v_id;
    if not found then raise exception 'HG_NOT_FOUND: no such problem' using errcode = '22023'; end if;
  end if;
  insert into horsegpt.status_updates (notice_id, state, body, created_by) values (v_id, p_state, v_body, v_me);
  perform horsegpt.audit_write('status.' || p_state, 'status_notice', v_id::text, null, jsonb_build_object('state', p_state), v_body);
  return v_id;
end $$;
revoke all on function horsegpt.status_board(), horsegpt.admin_status_post(uuid, text, text[], text, text) from public, anon, authenticated;
grant execute on function horsegpt.status_board() to anon, authenticated;
grant execute on function horsegpt.admin_status_post(uuid, text, text[], text, text) to authenticated;

insert into core.node_sources
  (home_table, id_column, key_columns, entity_type, kind, kind_column, label_column, owner_column, owner_relation, private_links, on_demand, description)
values
  ('status_notices', 'id', '{id}', 'document_artifact', 'status_notice', null, 'title', null, 'belongs_to', true, true, 'A problem on the public status page, made a node when first looked up'),
  ('status_updates', 'id', '{id}', 'document_artifact', 'status_update', null, null, null, 'belongs_to', true, true, 'An update to a problem on the status page, made a node when first looked up')
on conflict (home_table) do nothing;
drop trigger if exists status_notices_node on horsegpt.status_notices;
create trigger status_notices_node after delete on horsegpt.status_notices for each row execute function core.sync_node_trigger();
drop trigger if exists status_updates_node on horsegpt.status_updates;
create trigger status_updates_node after delete on horsegpt.status_updates for each row execute function core.sync_node_trigger();
