-- Staff tools about people: who is on staff and what they may refund, private notes on a member, and a read-only look at a
-- member's account with their yes, a time limit and a line in the log. Never message text, papers, or anybody under 18.
-- Undo: supabase/undo/UNDO_20261228000400_horsegpt_staff_people.sql
insert into horsegpt.system_settings (key, value, is_public, owner_only, description, value_kind, min_value, max_value, max_length, nullable, label, category, unit) values
  ('view_as_minutes', '30'::jsonb, false, true, 'How long staff can look at a member''s account after the member says yes.', 'integer', 1, 30, null, false, 'Minutes a member look lasts', 'Support', 'minutes')
on conflict (key) do nothing;
insert into horsegpt.setting_definitions (key, app_id, category, value_type, bounds_json, unit, label, help_text, risk_level)
select s.key, 'admin-support', s.category, s.value_kind, jsonb_build_object('min', s.min_value, 'max', s.max_value), s.unit, s.label, s.description, 'high'
  from horsegpt.system_settings s where s.key = 'view_as_minutes'
on conflict (key) do nothing;

create table if not exists horsegpt.staff_notes (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references auth.users(id) on delete cascade,
  author_id uuid references auth.users(id) on delete set null,
  body text not null check (char_length(btrim(body)) between 2 and 2000),
  created_at timestamptz not null default now(),
  removed_at timestamptz
);
create index if not exists idx_staff_notes_member_id on horsegpt.staff_notes (member_id, created_at desc);
create index if not exists idx_staff_notes_author_id on horsegpt.staff_notes (author_id);
alter table horsegpt.staff_notes enable row level security;
alter table horsegpt.staff_notes force row level security;
revoke all on horsegpt.staff_notes from public, anon, authenticated;
comment on table horsegpt.staff_notes is 'Private notes staff keep on a member. Members never see them.';

create or replace function horsegpt.admin_staff_save(p_member_no bigint, p_role text, p_refund_limit_cents integer, p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_user uuid; v_was horsegpt.admins%rowtype;
begin
  if not horsegpt.is_owner() then raise exception 'HG_OWNER_ONLY' using errcode = '42501'; end if;
  if char_length(btrim(coalesce(p_reason, ''))) < horsegpt.audit_reason_min() then raise exception 'HG_REASON: write why' using errcode = '22023'; end if;
  if p_role is null or p_role not in ('owner', 'helper') then raise exception 'HG_BAD_VALUE: owner or helper' using errcode = '22023'; end if;
  if p_refund_limit_cents < 0 then raise exception 'HG_BAD_VALUE: refund limit' using errcode = '22023'; end if;
  select a.user_id into v_user from horsegpt.accounts a where a.member_no = p_member_no and a.status = 'active';
  if v_user is null then raise exception 'HG_NOT_FOUND: no active member has that number' using errcode = '22023'; end if;
  if not horsegpt.is_adult_account(v_user) then raise exception 'HG_NOT_ALLOWED: staff must be 18 or older' using errcode = '42501'; end if;
  if v_user = (select auth.uid()) then raise exception 'HG_NOT_ALLOWED: not on your own account' using errcode = '42501'; end if;
  select * into v_was from horsegpt.admins where user_id = v_user for update;
  insert into horsegpt.admins (user_id, role, refund_limit_cents, granted_by) values (v_user, p_role, p_refund_limit_cents, (select auth.uid()))
  on conflict (user_id) do update set (role, refund_limit_cents) = (excluded.role, excluded.refund_limit_cents);
  perform horsegpt.audit_write('staff.save', 'member', v_user::text, case when v_was.user_id is null then null else jsonb_build_object('role', v_was.role, 'refund_limit_cents', v_was.refund_limit_cents) end,
                               jsonb_build_object('role', p_role, 'refund_limit_cents', p_refund_limit_cents), p_reason);
end $$;

create or replace function horsegpt.admin_staff_remove(p_user uuid, p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_was horsegpt.admins%rowtype; q record;
begin
  if not horsegpt.is_owner() then raise exception 'HG_OWNER_ONLY' using errcode = '42501'; end if;
  if char_length(btrim(coalesce(p_reason, ''))) < horsegpt.audit_reason_min() then raise exception 'HG_REASON: write why' using errcode = '22023'; end if;
  if p_user = (select auth.uid()) then raise exception 'HG_NOT_ALLOWED: not on your own account' using errcode = '42501'; end if;
  delete from horsegpt.admins where user_id = p_user returning * into v_was;
  if v_was.user_id is null then raise exception 'HG_NOT_FOUND: not on staff' using errcode = '22023'; end if;
  update horsegpt.support_desk set assigned_to = null where assigned_to = p_user;
  -- What they asked for or planned is called off. A change an Owner who is still here said yes to stays.
  for q in
    update horsegpt.rule_plans x set status = 'cancelled', decided_by = (select auth.uid()), decided_at = now(), note = 'Called off: the person who planned it is no longer on staff.'
     where (x.status = 'waiting' and x.asked_by = p_user) or (x.status = 'planned' and coalesce(x.decided_by, x.asked_by) = p_user)
    returning x.source, x.rule_key, x.value, x.run_at
  loop
    perform horsegpt.audit_write('rule.cancelled', 'rule_plan', q.source || '/' || q.rule_key, null, jsonb_build_object('value', q.value, 'run_at', q.run_at), p_reason);
  end loop;
  update horsegpt.support_sort_rules set assign_to = null where assign_to = p_user;
  perform horsegpt.audit_write('staff.remove', 'member', p_user::text, jsonb_build_object('role', v_was.role), null, p_reason);
end $$;

create or replace function horsegpt.admin_notes(p_member uuid)
returns table (id uuid, body text, author_name text, mine boolean, created_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not horsegpt.is_admin() then raise exception 'HG_ADMIN_ONLY' using errcode = '42501'; end if;
  return query select n.id, n.body, (select a.first_name || ' ' || a.last_name from horsegpt.accounts a where a.user_id = n.author_id), n.author_id = (select auth.uid()), n.created_at
    from horsegpt.staff_notes n where n.member_id = p_member and n.removed_at is null order by n.created_at desc limit 200;
end $$;

create or replace function horsegpt.admin_note_add(p_member uuid, p_body text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  if not horsegpt.is_admin() then raise exception 'HG_ADMIN_ONLY' using errcode = '42501'; end if;
  insert into horsegpt.staff_notes (member_id, author_id, body) values (p_member, (select auth.uid()), btrim(p_body)) returning id into v_id;
  perform horsegpt.audit_write('member.note', 'member', p_member::text, null, jsonb_build_object('note', v_id), null);
  return v_id;
end $$;
create or replace function horsegpt.admin_note_remove(p_note uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_member uuid;
begin
  if not horsegpt.is_admin() then raise exception 'HG_ADMIN_ONLY' using errcode = '42501'; end if;
  update horsegpt.staff_notes set removed_at = now() where id = p_note and removed_at is null and (author_id = (select auth.uid()) or horsegpt.is_owner()) returning member_id into v_member;
  if v_member is null then raise exception 'HG_NOT_FOUND: note' using errcode = '22023'; end if;
  perform horsegpt.audit_write('member.note_removed', 'member', v_member::text, jsonb_build_object('note', p_note), null, null);
end $$;

-- What a member's own screens hold, for as long as the look lasts. Each opening is a line in the log, and the first one tells the member.
create or replace function horsegpt.admin_member_look(p_session uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare s horsegpt.impersonation_sessions%rowtype; v_out jsonb;
begin
  if not horsegpt.is_admin() then raise exception 'HG_ADMIN_ONLY' using errcode = '42501'; end if;
  select * into s from horsegpt.impersonation_sessions where id = p_session and admin_id = (select auth.uid());
  if not found then raise exception 'HG_NOT_FOUND: look' using errcode = '22023'; end if;
  if s.ended_at is not null or s.expires_at <= now() or not horsegpt.flag_on('impersonation') then raise exception 'HG_ENDED: this look is over' using errcode = '55000'; end if;
  if s.member_id = (select auth.uid()) or not horsegpt.is_adult_account(s.member_id) then raise exception 'HG_MINOR: only an adult''s account can be looked at' using errcode = '42501'; end if;
  select jsonb_build_object('session', s.id, 'expires_at', s.expires_at, 'consent', s.consent_note,
    'member', jsonb_build_object('no', a.member_no, 'name', a.first_name || ' ' || a.last_name, 'city', a.city, 'state', a.residence_state, 'roles', a.roles, 'status', a.status,
                                 'joined', a.created_at, 'setup_done', a.setup_done_at is not null, 'plan', (select p.plan_slug from horsegpt.billing_plan_of(a.user_id) p),
                                 'questions_today', horsegpt.questions_used_today(a.user_id)),
    'horses', coalesce((select jsonb_agg(jsonb_build_object('id', h.id, 'name', h.name, 'barn_name', h.barn_name, 'seen_by', h.audience, 'hidden', h.hidden_at is not null) order by h.name)
                          from (select * from horsegpt.animals x where x.owner_id = a.user_id order by x.name limit 100) h), '[]'::jsonb),
    'pages', coalesce((select jsonb_agg(jsonb_build_object('name', p.name, 'slug', p.slug, 'hidden', p.hidden_at is not null) order by p.name) from horsegpt.profiles p where p.owner_id = a.user_id), '[]'::jsonb),
    'uploads', coalesce((select jsonb_agg(jsonb_build_object('kind', u.kind_detected, 'status', u.status, 'at', u.created_at) order by u.created_at desc)
                           from (select * from horsegpt.uploads x where x.owner_id = a.user_id order by x.created_at desc limit 20) u), '[]'::jsonb),
    'notices', coalesce((select jsonb_agg(jsonb_build_object('category', n.category, 'at', n.created_at, 'read', n.read_at is not null, 'email', n.email_state) order by n.created_at desc)
                           from (select * from horsegpt.notifications x where x.user_id = a.user_id order by x.created_at desc limit 20) n), '[]'::jsonb),
    'tickets', coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'subject', t.subject, 'status', t.status, 'at', t.created_at) order by t.created_at desc) from horsegpt.support_tickets t where t.user_id = a.user_id), '[]'::jsonb),
    'switched_off', (select coalesce(jsonb_agg(f.key), '[]'::jsonb) from horsegpt.feature_flags f where f.key like 'app\_%' and not f.enabled))
    into v_out from horsegpt.accounts a where a.user_id = s.member_id;
  perform horsegpt.audit_write('impersonation.look', 'member', s.member_id::text, null, jsonb_build_object('session', s.id), null);
  if not exists (select 1 from horsegpt.notifications n where n.user_id = s.member_id and n.kind = 'account_look' and n.ref_id = s.id) then
    perform horsegpt.notify(s.member_id, 'safety', 'account_look', 'Staff looked at your account',
      'Somebody on our staff opened a read-only look at your account. They wrote that you said yes. They can''t see your messages or papers, or change anything. If you didn''t say yes, tell us.',
      '/support/new', null, 'account_look', s.id);
  end if;
  return v_out;
end $$;

create or replace function horsegpt.admin_looks(p_limit integer default 50)
returns table (id uuid, admin_name text, member_name text, member_no bigint, consent_note text, started_at timestamptz, expires_at timestamptz, ended_at timestamptz, open_mine boolean)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not horsegpt.is_admin() then raise exception 'HG_ADMIN_ONLY' using errcode = '42501'; end if;
  return query select s.id, (select a.first_name || ' ' || a.last_name from horsegpt.accounts a where a.user_id = s.admin_id), m.first_name || ' ' || m.last_name, m.member_no::bigint,
      s.consent_note, s.started_at, s.expires_at, s.ended_at, s.admin_id = (select auth.uid()) and s.ended_at is null and s.expires_at > now()
    from horsegpt.impersonation_sessions s left join horsegpt.accounts m on m.user_id = s.member_id order by s.started_at desc limit least(greatest(coalesce(p_limit, 50), 1), 200);
end $$;

revoke all on function horsegpt.admin_staff_save(bigint, text, integer, text), horsegpt.admin_staff_remove(uuid, text), horsegpt.admin_notes(uuid), horsegpt.admin_note_add(uuid, text),
  horsegpt.admin_note_remove(uuid), horsegpt.admin_member_look(uuid), horsegpt.admin_looks(integer) from public, anon, authenticated;
grant execute on function horsegpt.admin_staff_save(bigint, text, integer, text), horsegpt.admin_staff_remove(uuid, text), horsegpt.admin_notes(uuid), horsegpt.admin_note_add(uuid, text),
  horsegpt.admin_note_remove(uuid), horsegpt.admin_member_look(uuid), horsegpt.admin_looks(integer) to authenticated;
insert into core.node_sources
  (home_table, id_column, key_columns, entity_type, kind, kind_column, label_column, owner_column, owner_relation, private_links, on_demand, description)
values ('staff_notes', 'id', '{id}', 'document_artifact', 'staff_note', null, null, null, 'belongs_to', true, true, 'A private staff note, made a node when first looked up')
on conflict (home_table) do nothing;
create trigger staff_notes_node after delete on horsegpt.staff_notes for each row execute function core.sync_node_trigger();
