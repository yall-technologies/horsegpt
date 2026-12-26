-- When staff hide something after a report, its owner is told why and can ask once for a second look. Staff see how long each
-- report and each second look has waited, and can put the item back. Hiding was one-way before and nobody was told.
-- Undo: supabase/undo/UNDO_20261226130000_horsegpt_second_look.sql

insert into horsegpt.system_settings (key, value, is_public, owner_only, description, value_kind, min_value, max_value, max_length, nullable, label, category, unit) values
  ('report_answer_hours', '24'::jsonb, false, false, 'How long staff have to decide a report. Later ones are marked late on the reports list.', 'integer', 1, 720, null, false, 'Decide a report within', 'Reports', 'hours'),
  ('second_look_hours', '48'::jsonb, false, false, 'How long staff have to answer a member who asks for a second look at something staff hid.', 'integer', 1, 720, null, false, 'Answer a second look within', 'Reports', 'hours'),
  ('hidden_items_rows', '200'::jsonb, false, false, 'The most hidden things the safety page lists for a member, newest first.', 'integer', 20, 1000, null, false, 'Things we hid: most rows', 'Reports', 'rows'),
  ('second_looks_rows', '500'::jsonb, false, false, 'The most waiting second looks staff see at once, the soonest due first.', 'integer', 50, 2000, null, false, 'Second looks: most rows', 'Reports', 'rows')
on conflict (key) do nothing;
insert into horsegpt.setting_definitions (key, app_id, category, value_type, bounds_json, unit, label, help_text, risk_level)
select s.key, 'admin-support', s.category, s.value_kind, jsonb_build_object('min', s.min_value, 'max', s.max_value), s.unit, s.label, s.description, 'low'
  from horsegpt.system_settings s where s.key in ('report_answer_hours', 'second_look_hours', 'hidden_items_rows', 'second_looks_rows')
on conflict (key) do nothing;

insert into horsegpt.feature_flags (key, enabled, touches_money, description) values
  ('second_look', true, false, 'Members can ask staff to look again at something staff hid. Off: the ask goes to Support as a ticket, and staff can still answer the ones already asked.')
on conflict (key) do nothing;

create table horsegpt.hidden_items (
  id uuid primary key default gen_random_uuid(),
  report_id uuid not null references horsegpt.reports(id) on delete cascade,
  target_kind text not null, target_id uuid not null,
  owner uuid not null references auth.users(id) on delete cascade,
  hidden_at timestamptz not null default now(),
  status text not null default 'hidden' check (status in ('hidden', 'asked', 'restored', 'kept')),
  ask_note text check (char_length(ask_note) <= 1500),
  asked_at timestamptz, due_at timestamptz,
  decided_at timestamptz, decided_by uuid references auth.users(id) on delete set null,
  decision_note text check (char_length(decision_note) <= 500)
);
create unique index hidden_items_one_open on horsegpt.hidden_items (target_kind, target_id) where status in ('hidden', 'asked');
create index hidden_items_owner_idx on horsegpt.hidden_items (owner, hidden_at desc);
create index hidden_items_waiting_idx on horsegpt.hidden_items (due_at) where status = 'asked';
create index hidden_items_report_idx on horsegpt.hidden_items (report_id);
create index hidden_items_decided_by_idx on horsegpt.hidden_items (decided_by);
alter table horsegpt.hidden_items enable row level security;
alter table horsegpt.hidden_items force row level security;
revoke all on horsegpt.hidden_items from public, anon, authenticated;
insert into core.node_sources
  (home_table, id_column, key_columns, entity_type, kind, kind_column, label_column, owner_column, owner_relation, private_links, on_demand, description)
values ('hidden_items', 'id', '{id}', 'document_artifact', 'hidden_item', null, null, 'owner', 'belongs_to', true, false, 'Something staff hid after a report, and the owner''s second look at it')
on conflict (home_table) do nothing;
create trigger hidden_items_node after insert or delete or update of owner, report_id, decided_by on horsegpt.hidden_items for each row execute function core.sync_node_trigger();

create function horsegpt.reported_words(p_kind text) returns text language sql immutable set search_path = '' as $$
  select case p_kind when 'profile' then 'page' when 'animal' then 'horse' when 'post' then 'post' when 'comment' then 'comment' when 'message' then 'message'
    when 'group' then 'group' when 'group_post' then 'group post' when 'group_message' then 'group message' when 'meet_profile' then 'Meet card'
    when 'barn_announcement' then 'barn announcement' when 'listing' then 'ad' when 'member' then 'pages, horses and posts' else 'item' end;
$$;
revoke all on function horsegpt.reported_words(text) from public, anon, authenticated;

-- Runs once for each closed report; the open row makes sure the owner is told once. The note never says that a member reported it:
-- in a private chat that can only be the other person.
create function horsegpt.tell_hidden_owner() returns trigger language plpgsql security definer set search_path = '' as $$
declare r horsegpt.reports%rowtype; v_id uuid;
begin
  select * into r from horsegpt.reports where id = new.report_id;
  if r.target_owner is null then return new; end if;
  r.target_kind := coalesce(r.exact_kind, r.target_kind);  -- an ad is saved as a post with the exact word beside it
  insert into horsegpt.hidden_items (report_id, target_kind, target_id, owner, hidden_at) values (r.id, r.target_kind, r.target_id, r.target_owner, new.acted_at)
    on conflict (target_kind, target_id) where status in ('hidden', 'asked') do nothing returning id into v_id;
  if v_id is not null then
    perform horsegpt.notify(r.target_owner, 'safety', 'item_hidden', 'We hid your ' || horsegpt.reported_words(r.target_kind),
      case when r.found_by_check then 'Our automatic check pointed it out and a person' else 'A person' end || ' on our team checked it. If you think that is a mistake, ask for a second look.', '/safety#hidden', null, 'hidden_item', v_id);
  end if;
  return new;
end $$;
revoke all on function horsegpt.tell_hidden_owner() from public, anon, authenticated;
create trigger report_actions_tell_owner after insert on horsegpt.report_actions for each row when (new.action = 'hide') execute function horsegpt.tell_hidden_owner();

-- In places with few people the reason would point at whoever picked it, so it stays empty there.
create function horsegpt.my_hidden_items() returns table (id uuid, target_kind text, target_id uuid, reason text, status text, hidden_at timestamptz, ask_note text, asked_at timestamptz, due_at timestamptz, decided_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select h.id, h.target_kind, h.target_id,
      case when h.target_kind not in ('message', 'group_message', 'group_post', 'group', 'barn_announcement') then r.reason end, h.status, h.hidden_at, h.ask_note, h.asked_at, h.due_at, h.decided_at
    from horsegpt.hidden_items h join horsegpt.reports r on r.id = h.report_id
   where h.owner = (select auth.uid()) and horsegpt.is_member() order by h.hidden_at desc limit horsegpt.setting_int('hidden_items_rows');
$$;

-- The same "Ask us to look again" as before. False means staff hid it before this change, and the app sends a support ticket.
create function horsegpt.second_look_ask(p_kind text, p_target uuid, p_note text) returns boolean language plpgsql security definer set search_path = '' as $$
declare h horsegpt.hidden_items%rowtype; a record;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  if not horsegpt.starter_switch_on('second_look') then return false; end if;
  select * into h from horsegpt.hidden_items x where x.target_kind = p_kind and x.target_id = p_target and x.owner = (select auth.uid()) order by x.hidden_at desc limit 1 for update;
  if not found then return false; end if;
  if h.status <> 'hidden' then raise exception 'HG_ASKED: this can''t be asked again' using errcode = '22023'; end if;
  update horsegpt.hidden_items set status = 'asked', ask_note = nullif(left(btrim(coalesce(p_note, '')), 1500), ''), asked_at = now(),
      due_at = now() + make_interval(hours => horsegpt.setting_int('second_look_hours')) where id = h.id;
  for a in select ad.user_id from horsegpt.admins ad loop
    perform horsegpt.notify(a.user_id, 'safety', 'second_look', 'A member asks for a second look at a hidden ' || horsegpt.reported_words(h.target_kind), null, '/admin/reports#second-looks', null, 'hidden_item', h.id);
  end loop;
  return true;
end $$;

create function horsegpt.admin_second_looks() returns table (id uuid, report_id uuid, target_kind text, target_id uuid, reason text, staff_note text, owner_name text, ask_note text, asked_at timestamptz, due_at timestamptz, late boolean)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not horsegpt.is_admin() then raise exception 'Only an admin can see second looks' using errcode = '42501'; end if;
  return query select h.id, h.report_id, h.target_kind, h.target_id, r.reason,
      (select x.note from horsegpt.report_actions x where x.report_id = r.id order by x.acted_at desc limit 1),
      coalesce((select c.first_name || ' ' || c.last_name from horsegpt.accounts c where c.user_id = h.owner), 'UNKNOWN'), h.ask_note, h.asked_at, h.due_at, h.due_at < now()
    from horsegpt.hidden_items h join horsegpt.reports r on r.id = h.report_id where h.status = 'asked' order by h.due_at limit horsegpt.setting_int('second_looks_rows');
end $$;

-- Puts back exactly what that decision hid: for a whole member, only the rows hidden at the same moment.
create function horsegpt.admin_second_look_decide(p_id uuid, p_action text, p_note text) returns void language plpgsql security definer set search_path = '' as $$
declare h horsegpt.hidden_items%rowtype; v_note text := nullif(left(btrim(coalesce(p_note, '')), 500), '');
begin
  if not horsegpt.is_admin() then raise exception 'Only an admin can decide this' using errcode = '42501'; end if;
  if p_action not in ('restore', 'keep') then raise exception 'Unknown action' using errcode = '22023'; end if;
  update horsegpt.hidden_items set status = case p_action when 'restore' then 'restored' else 'kept' end, decided_at = now(), decided_by = (select auth.uid()), decision_note = v_note
   where id = p_id and status = 'asked' returning * into h;
  if not found then raise exception 'HG_NOT_OPEN: this is already decided' using errcode = '22023'; end if;
  if p_action = 'restore' then
    perform set_config('horsegpt.allow_hide', 'on', true);
    case h.target_kind
      when 'profile' then update horsegpt.profiles set hidden_at = null, hidden_by = null where id = h.target_id;
      when 'animal' then update horsegpt.animals set hidden_at = null, hidden_by = null where id = h.target_id;
      when 'post' then update horsegpt.posts set hidden_at = null, hidden_by = null where id = h.target_id;
      when 'comment' then update horsegpt.post_comments set hidden_at = null, hidden_by = null where id = h.target_id;
      when 'group_post' then update horsegpt.group_posts set hidden_at = null, hidden_by = null where id = h.target_id;
      when 'meet_profile' then update horsegpt.meet_profiles set hidden_at = null, hidden_by = null where user_id = h.target_id;
      when 'group' then update horsegpt.groups set hidden_at = null, hidden_by = null where id = h.target_id;
      when 'barn_announcement' then update horsegpt.barn_announcements set hidden_at = null, hidden_by = null where id = h.target_id;
      when 'message' then update horsegpt_lockbox.dm_messages set hidden_at = null, hidden_by = null where id = h.target_id;
      when 'group_message' then update horsegpt_lockbox.group_messages set hidden_at = null, hidden_by = null where id = h.target_id;
      when 'listing' then update horsegpt.listings set hidden_at = null, hidden_by = null where id = h.target_id;
      when 'member' then
        update horsegpt.profiles set hidden_at = null, hidden_by = null where owner_id = h.target_id and hidden_at = h.hidden_at;
        update horsegpt.animals set hidden_at = null, hidden_by = null where owner_id = h.target_id and hidden_at = h.hidden_at;
        update horsegpt.posts set hidden_at = null, hidden_by = null where author = h.target_id and hidden_at = h.hidden_at;
        update horsegpt.post_comments set hidden_at = null, hidden_by = null where author = h.target_id and hidden_at = h.hidden_at;
        update horsegpt.group_posts set hidden_at = null, hidden_by = null where author = h.target_id and hidden_at = h.hidden_at;
        update horsegpt.meet_profiles set hidden_at = null, hidden_by = null where user_id = h.target_id and hidden_at = h.hidden_at;
      else raise exception 'Unknown kind of hidden item' using errcode = '22023';
    end case;
    perform set_config('horsegpt.allow_hide', 'off', true);
  end if;
  insert into horsegpt.audit_log (actor, action, target_kind, target_id, after, reason)
  values ((select auth.uid()), 'second_look.' || p_action, 'hidden_item', h.id::text, jsonb_build_object('action', p_action, 'report', h.report_id), v_note);
  perform horsegpt.notify(h.owner, 'safety', 'second_look_done',
    case p_action when 'restore' then 'We put your ' || horsegpt.reported_words(h.target_kind) || ' back' else 'Your ' || horsegpt.reported_words(h.target_kind) || case h.target_kind when 'member' then ' stay hidden' else ' stays hidden' end end,
    case when p_action = 'restore' and h.target_kind = 'listing' then 'You were right to ask. Your ad is off the market until you put it up again.' when p_action = 'restore' then 'You were right to ask. Members can see it again.' else 'A person looked at it again and kept the decision.' end, '/safety#hidden', null, 'hidden_item', h.id);
end $$;

revoke all on function horsegpt.my_hidden_items(), horsegpt.second_look_ask(text, uuid, text), horsegpt.admin_second_looks(), horsegpt.admin_second_look_decide(uuid, text, text) from public, anon;
grant execute on function horsegpt.my_hidden_items(), horsegpt.second_look_ask(text, uuid, text), horsegpt.admin_second_looks(), horsegpt.admin_second_look_decide(uuid, text, text) to authenticated;
