-- The support desk: who has a ticket, how urgent it is, labels, rules that sort new tickets, targets staff can change, ready-made
-- replies staff can write, and a one-tap rating when a ticket is done. No ticket or message changes.
-- Undo: supabase/undo/UNDO_20261225200200_horsegpt_support_desk.sql
insert into horsegpt.system_settings (key, value, is_public, owner_only, description, value_kind, min_value, max_value, max_length, nullable, label, category, unit) values
  ('support_first_reply_days', '2'::jsonb, false, false, 'Working days to answer a new message to support. A ticket past this shows as late.', 'integer', 1, 30, null, false, 'Days to a first answer', 'Support', 'working days'),
  ('support_solve_days', '5'::jsonb, false, false, 'Working days to finish a ticket. One past this shows as late.', 'integer', 1, 90, null, false, 'Days to finish a ticket', 'Support', 'working days'),
  ('support_quiet_close_days', '14'::jsonb, false, false, 'A ticket that waits on the member this long closes by itself. They are told, and can open it again by answering. A ticket about safety or a child never closes by itself. 0 never closes one.', 'integer', 0, 365, null, false, 'Days before a quiet ticket closes', 'Support', 'days'),
  ('support_rating_days', '14'::jsonb, false, false, 'How long after a ticket is closed the member is asked how it went. 0 never asks.', 'integer', 0, 365, null, false, 'Days a member can rate the help', 'Support', 'days')
on conflict (key) do nothing;
insert into horsegpt.setting_definitions (key, app_id, category, value_type, bounds_json, unit, label, help_text, risk_level)
select s.key, 'admin-support', s.category, s.value_kind, jsonb_build_object('min', s.min_value, 'max', s.max_value), s.unit, s.label, s.description, 'low'
  from horsegpt.system_settings s where s.key in ('support_first_reply_days', 'support_solve_days', 'support_quiet_close_days', 'support_rating_days')
on conflict (key) do nothing;

create table if not exists horsegpt.support_desk (
  ticket_id uuid primary key references horsegpt.support_tickets(id) on delete cascade,
  assigned_to uuid references auth.users(id) on delete set null,
  urgency text not null default 'normal' check (urgency in ('normal', 'high', 'urgent')),
  labels text[] not null default '{}' check (cardinality(labels) <= 10),
  solve_by timestamptz,
  rating text check (rating in ('good', 'okay', 'bad')),
  rating_note text check (char_length(rating_note) <= 500),
  rated_at timestamptz,
  updated_at timestamptz not null default now()
);
create index if not exists idx_support_desk_assigned_to on horsegpt.support_desk (assigned_to);
create table if not exists horsegpt.support_sort_rules (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 2 and 80),
  topics text[] not null default '{}',
  words text[] not null default '{}' check (cardinality(words) <= 40),
  about_child boolean,
  set_urgency text check (set_urgency in ('normal', 'high', 'urgent')),
  assign_to uuid references auth.users(id) on delete set null,
  add_label text check (char_length(add_label) between 2 and 40),
  sort integer not null default 100,
  active boolean not null default true
);
create index if not exists idx_support_sort_rules_assign_to on horsegpt.support_sort_rules (assign_to);
alter table horsegpt.support_desk enable row level security;
alter table horsegpt.support_desk force row level security;
alter table horsegpt.support_sort_rules enable row level security;
alter table horsegpt.support_sort_rules force row level security;
revoke all on horsegpt.support_desk, horsegpt.support_sort_rules from public, anon, authenticated;
comment on table horsegpt.support_desk is 'What staff add to a ticket: who has it, how urgent, labels, and how the member rated the help.';
comment on table horsegpt.support_sort_rules is 'Rules that sort a new ticket: by topic, by words, or when it is about a child.';
insert into horsegpt.support_sort_rules (name, topics, about_child, set_urgency, add_label, sort) values
  ('About a child', '{}', true, 'urgent', 'child', 10),
  ('Safety', '{safety,child_account}', null, 'urgent', 'safety', 20),
  ('Money', '{plan}', null, 'high', 'billing', 30);

-- Sorts one new message to support. The first message carries the words, so this runs after it is written.
create or replace function horsegpt.support_sort()
returns trigger language plpgsql security definer set search_path = '' as $$
declare t horsegpt.support_tickets%rowtype; r record; v_text text; v_rank integer := 0; v_labels text[] := '{}'; v_who uuid; v_new integer;
begin
  if new.from_support or exists (select 1 from horsegpt.support_desk d where d.ticket_id = new.ticket_id) then return new; end if;
  select * into t from horsegpt.support_tickets where id = new.ticket_id;
  v_text := lower(t.subject || ' ' || new.body);
  for r in select * from horsegpt.support_sort_rules x where x.active order by x.sort, x.name loop
    if (cardinality(r.topics) = 0 or t.topic = any (r.topics)) and (r.about_child is null or t.about_child = r.about_child)
       and (cardinality(r.words) = 0 or exists (select 1 from unnest(r.words) w where position(lower(btrim(w)) in v_text) > 0)) then
      v_new := case r.set_urgency when 'urgent' then 2 when 'high' then 1 else 0 end;
      v_rank := greatest(v_rank, v_new);
      v_who := coalesce(v_who, r.assign_to);
      if r.add_label is not null and not r.add_label = any (v_labels) and cardinality(v_labels) < 10 then v_labels := v_labels || r.add_label; end if;
    end if;
  end loop;
  insert into horsegpt.support_desk (ticket_id, assigned_to, urgency, labels, solve_by)
  values (t.id, v_who, (array['normal', 'high', 'urgent'])[v_rank + 1], v_labels, horsegpt.add_business_days(t.created_at, horsegpt.setting_int('support_solve_days')))
  on conflict (ticket_id) do nothing;
  if t.first_reply_at is null then
    update horsegpt.support_tickets set due_at = horsegpt.add_business_days(t.created_at, horsegpt.setting_int('support_first_reply_days')) where id = t.id;
  end if;
  return new;
end $$;
create trigger support_messages_sort after insert on horsegpt.support_messages for each row execute function horsegpt.support_sort();

-- When a ticket is late: nobody answered in time, or it isn't finished in time. The desk, its numbers and the alert all ask this.
create or replace function horsegpt.ticket_late(p_status text, p_due_at timestamptz, p_solve_by timestamptz)
returns boolean language sql stable security definer set search_path = '' as $$
  select (p_status = 'open' and coalesce(p_due_at < now(), false)) or (p_status <> 'closed' and coalesce(p_solve_by < now(), false));
$$;

-- The desk list. Late first, then urgent, then the oldest.
create or replace function horsegpt.admin_desk(p_status text default null, p_who text default null, p_search text default null, p_limit integer default 200)
returns table (id uuid, ticket_no bigint, topic text, subject text, status text, urgency text, labels text[], assigned_to uuid, assigned_name text,
               member_name text, member_no bigint, about_child boolean, due_at timestamptz, solve_by timestamptz, late boolean, answered boolean,
               rating text, created_at timestamptz, updated_at timestamptz, messages integer)
language plpgsql stable security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); v_q text := nullif(lower(btrim(coalesce(p_search, ''))), '');
begin
  if not horsegpt.is_admin() then raise exception 'HG_ADMIN_ONLY' using errcode = '42501'; end if;
  return query
    select t.id, t.ticket_no, t.topic, t.subject, t.status, coalesce(d.urgency, 'normal'), coalesce(d.labels, '{}'), d.assigned_to,
           (select a.first_name || ' ' || a.last_name from horsegpt.accounts a where a.user_id = d.assigned_to), m.first_name || ' ' || m.last_name, m.member_no::bigint,
           t.about_child, t.due_at, d.solve_by, horsegpt.ticket_late(t.status, t.due_at, d.solve_by) as late,
           t.first_reply_at is not null, d.rating, t.created_at, t.updated_at,
           (select count(*)::integer from horsegpt.support_messages s where s.ticket_id = t.id)
      from horsegpt.support_tickets t left join horsegpt.support_desk d on d.ticket_id = t.id left join horsegpt.accounts m on m.user_id = t.user_id
     where (p_status is null or t.status = p_status)
       and (p_who is null or (p_who = 'me' and d.assigned_to = v_me) or (p_who = 'nobody' and d.assigned_to is null))
       and (v_q is null or position(v_q in lower(t.subject || ' ' || t.ticket_no || ' ' || coalesce(m.first_name || ' ' || m.last_name, '') || ' ' || array_to_string(coalesce(d.labels, '{}'), ' '))) > 0
            or exists (select 1 from horsegpt.support_messages s where s.ticket_id = t.id and position(v_q in lower(s.body)) > 0))
     order by 15 desc, case coalesce(d.urgency, 'normal') when 'urgent' then 0 when 'high' then 1 else 2 end, case when t.status = 'closed' then null else t.created_at end, t.updated_at desc
     limit least(greatest(coalesce(p_limit, 200), 1), 500);
end $$;

create or replace function horsegpt.admin_desk_set(p_ticket uuid, p_assigned uuid, p_urgency text, p_labels text[])
returns void language plpgsql security definer set search_path = '' as $$
declare d horsegpt.support_desk%rowtype; v_labels text[];
begin
  if not horsegpt.is_admin() then raise exception 'HG_ADMIN_ONLY' using errcode = '42501'; end if;
  if not exists (select 1 from horsegpt.support_tickets t where t.id = p_ticket) then raise exception 'HG_NOT_FOUND: ticket' using errcode = '22023'; end if;
  if p_assigned is not null and not exists (select 1 from horsegpt.admins a where a.user_id = p_assigned) then raise exception 'HG_BAD_VALUE: pick somebody on staff' using errcode = '22023'; end if;
  if p_urgency is null or p_urgency not in ('normal', 'high', 'urgent') then raise exception 'HG_BAD_VALUE: urgency' using errcode = '22023'; end if;
  select coalesce(array_agg(distinct left(lower(btrim(x)), 40)), '{}') into v_labels from unnest(coalesce(p_labels, '{}')) x where char_length(btrim(x)) >= 2;
  if cardinality(v_labels) > 10 then raise exception 'HG_BAD_VALUE: ten labels at most' using errcode = '22023'; end if;
  select * into d from horsegpt.support_desk where ticket_id = p_ticket for update;
  insert into horsegpt.support_desk (ticket_id, assigned_to, urgency, labels, updated_at) values (p_ticket, p_assigned, p_urgency, v_labels, now())
  on conflict (ticket_id) do update set assigned_to = excluded.assigned_to, urgency = excluded.urgency, labels = excluded.labels, updated_at = now();
  perform horsegpt.audit_write('ticket.sort', 'ticket', p_ticket::text, jsonb_build_object('assigned_to', d.assigned_to, 'urgency', d.urgency, 'labels', d.labels),
                               jsonb_build_object('assigned_to', p_assigned, 'urgency', p_urgency, 'labels', v_labels), null);
end $$;

create or replace function horsegpt.admin_sort_rules()
returns table (id uuid, name text, topics text[], words text[], about_child boolean, set_urgency text, assign_to uuid, assign_name text, add_label text, sort integer, active boolean)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not horsegpt.is_admin() then raise exception 'HG_ADMIN_ONLY' using errcode = '42501'; end if;
  return query select r.id, r.name, r.topics, r.words, r.about_child, r.set_urgency, r.assign_to,
      (select a.first_name || ' ' || a.last_name from horsegpt.accounts a where a.user_id = r.assign_to), r.add_label, r.sort, r.active
    from horsegpt.support_sort_rules r order by r.sort, r.name;
end $$;

create or replace function horsegpt.admin_sort_rule_save(p_id uuid, p_rule jsonb, p_reason text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_id uuid := coalesce(p_id, gen_random_uuid()); v_was jsonb; v_words text[]; v_topics text[]; v_who uuid := nullif(p_rule ->> 'assign_to', '')::uuid;
begin
  if not horsegpt.is_admin() then raise exception 'HG_ADMIN_ONLY' using errcode = '42501'; end if;
  if char_length(btrim(coalesce(p_reason, ''))) < horsegpt.audit_reason_min() then raise exception 'HG_REASON: write why' using errcode = '22023'; end if;
  if v_who is not null and not exists (select 1 from horsegpt.admins a where a.user_id = v_who) then raise exception 'HG_BAD_VALUE: pick somebody on staff' using errcode = '22023'; end if;
  select coalesce(array_agg(btrim(x)), '{}') into v_words from jsonb_array_elements_text(coalesce(p_rule -> 'words', '[]')) x where char_length(btrim(x)) >= 2;
  select coalesce(array_agg(x), '{}') into v_topics from jsonb_array_elements_text(coalesce(p_rule -> 'topics', '[]')) x;
  select to_jsonb(r) into v_was from horsegpt.support_sort_rules r where r.id = v_id for update;
  if p_id is not null and v_was is null then raise exception 'HG_NOT_FOUND: rule' using errcode = '22023'; end if;
  insert into horsegpt.support_sort_rules (id, name, topics, words, about_child, set_urgency, assign_to, add_label, sort, active)
  values (v_id, btrim(p_rule ->> 'name'), v_topics, v_words, (p_rule ->> 'about_child')::boolean, nullif(p_rule ->> 'set_urgency', ''), v_who,
          nullif(lower(btrim(coalesce(p_rule ->> 'add_label', ''))), ''), coalesce((p_rule ->> 'sort')::integer, 100), coalesce((p_rule ->> 'active')::boolean, true))
  on conflict (id) do update set name = excluded.name, topics = excluded.topics, words = excluded.words, about_child = excluded.about_child,
    set_urgency = excluded.set_urgency, assign_to = excluded.assign_to, add_label = excluded.add_label, sort = excluded.sort, active = excluded.active;
  perform horsegpt.audit_write('support.sort_rule', 'support_rule', v_id::text, v_was, p_rule, p_reason);
  return v_id;
end $$;

-- Ready-made replies. An empty body takes the reply off the list; the log keeps its words.
create or replace function horsegpt.admin_reply_save(p_id uuid, p_title text, p_body text, p_reason text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_id uuid := coalesce(p_id, gen_random_uuid()); v_was jsonb; v_body text := btrim(coalesce(p_body, '')); v_topic text;
begin
  if not horsegpt.is_admin() then raise exception 'HG_ADMIN_ONLY' using errcode = '42501'; end if;
  if char_length(btrim(coalesce(p_reason, ''))) < horsegpt.audit_reason_min() then raise exception 'HG_REASON: write why' using errcode = '22023'; end if;
  select to_jsonb(r) into v_was from horsegpt.support_replies r where r.id = v_id for update;
  if p_id is not null and v_was is null then raise exception 'HG_NOT_FOUND: reply' using errcode = '22023'; end if;
  -- The table wants a short code of its own for each reply.
  v_topic := coalesce(v_was ->> 'topic', 'own_' || left(replace(v_id::text, '-', ''), 12));
  if v_body = '' then
    if v_was is null then raise exception 'HG_BAD_VALUE: write the reply' using errcode = '22023'; end if;
    delete from horsegpt.support_replies where id = v_id;
  else
    insert into horsegpt.support_replies (id, topic, title, body, sort) values (v_id, v_topic, btrim(p_title), v_body, coalesce((v_was ->> 'sort')::integer, 100))
    on conflict (id) do update set title = excluded.title, body = excluded.body;
  end if;
  perform horsegpt.audit_write('support.reply', 'support_reply', v_id::text, v_was, case when v_body = '' then null else jsonb_build_object('title', p_title, 'body', v_body) end, p_reason);
  return v_id;
end $$;

-- The member says how it went, once the ticket is closed.
create or replace function horsegpt.support_rate(p_ticket uuid, p_rating text, p_note text default null)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_rating is null or p_rating not in ('good', 'okay', 'bad') then raise exception 'HG_BAD_VALUE: good, okay or bad' using errcode = '22023'; end if;
  if not horsegpt.is_member() or not exists (select 1 from horsegpt.support_tickets t where t.id = p_ticket and t.user_id = (select auth.uid()) and t.status = 'closed'
       and coalesce(t.closed_at, t.updated_at) > now() - make_interval(days => horsegpt.setting_int('support_rating_days'))) then
    raise exception 'HG_NOT_OPEN: this ticket can''t be rated' using errcode = '42501';
  end if;
  insert into horsegpt.support_desk (ticket_id, rating, rating_note, rated_at) values (p_ticket, p_rating, nullif(left(btrim(coalesce(p_note, '')), 500), ''), now())
  on conflict (ticket_id) do update set rating = excluded.rating, rating_note = excluded.rating_note, rated_at = now();
end $$;
create or replace function horsegpt.support_my_rating(p_ticket uuid)
returns table (can_rate boolean, rating text)
language sql stable security definer set search_path = '' as $$
  select t.status = 'closed' and coalesce(t.closed_at, t.updated_at) > now() - make_interval(days => horsegpt.setting_int('support_rating_days')), d.rating
    from horsegpt.support_tickets t left join horsegpt.support_desk d on d.ticket_id = t.id
   where t.id = p_ticket and t.user_id = (select auth.uid()) and horsegpt.is_member();
$$;

-- How the desk is doing over the last days.
create or replace function horsegpt.admin_desk_numbers(p_days integer default 30)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_from timestamptz := now() - make_interval(days => least(greatest(coalesce(p_days, 30), 1), 365));
begin
  if not horsegpt.is_admin() then raise exception 'HG_ADMIN_ONLY' using errcode = '42501'; end if;
  return (select jsonb_build_object('new', count(*) filter (where t.created_at > v_from), 'open', count(*) filter (where t.status = 'open'),
      'waiting', count(*) filter (where t.status = 'waiting'), 'closed', count(*) filter (where t.closed_at > v_from),
      'late', count(*) filter (where horsegpt.ticket_late(t.status, t.due_at, d.solve_by)),
      'first_reply_hours', round((avg(extract(epoch from t.first_reply_at - t.created_at)) filter (where t.first_reply_at is not null and t.created_at > v_from) / 3600)::numeric, 1),
      'good', count(*) filter (where d.rating = 'good' and d.rated_at > v_from), 'okay', count(*) filter (where d.rating = 'okay' and d.rated_at > v_from),
      'bad', count(*) filter (where d.rating = 'bad' and d.rated_at > v_from))
    from horsegpt.support_tickets t left join horsegpt.support_desk d on d.ticket_id = t.id);
end $$;

-- Closes tickets that waited too long on the member, and tells them. One about safety or a child stays open until staff close it.
create or replace function horsegpt.svc_support_quiet_close()
returns integer language plpgsql security definer set search_path = '' as $$
declare v_days integer := horsegpt.setting_int('support_quiet_close_days'); n integer := 0; t record;
begin
  if not horsegpt.is_admin() and coalesce((select auth.role()), '') <> 'service_role' then raise exception 'HG_ADMIN_ONLY' using errcode = '42501'; end if;
  if v_days = 0 then return 0; end if;
  for t in
    update horsegpt.support_tickets x set status = 'closed', closed_at = now()
     where x.status = 'waiting' and x.updated_at < now() - make_interval(days => v_days)
       and not x.about_child and x.topic not in ('safety', 'child_account')
       and not exists (select 1 from horsegpt.support_desk d where d.ticket_id = x.id and d.labels && array['child', 'safety'])
    returning x.id, x.user_id, x.subject
  loop
    perform horsegpt.notify(t.user_id, 'account', 'ticket_closed', 'We closed your support ticket: ' || t.subject,
      'We didn''t hear back, so we closed it. If you still need help, answer it and it opens again.', '/support/' || t.id, null, 'ticket', t.id);
    n := n + 1;
  end loop;
  return n;
end $$;

revoke all on function horsegpt.support_sort(), horsegpt.ticket_late(text, timestamptz, timestamptz), horsegpt.admin_desk(text, text, text, integer), horsegpt.admin_desk_set(uuid, uuid, text, text[]), horsegpt.admin_sort_rules(),
  horsegpt.admin_sort_rule_save(uuid, jsonb, text), horsegpt.admin_reply_save(uuid, text, text, text), horsegpt.support_rate(uuid, text, text),
  horsegpt.support_my_rating(uuid), horsegpt.admin_desk_numbers(integer), horsegpt.svc_support_quiet_close() from public, anon, authenticated;
grant execute on function horsegpt.admin_desk(text, text, text, integer), horsegpt.admin_desk_set(uuid, uuid, text, text[]), horsegpt.admin_sort_rules(),
  horsegpt.admin_sort_rule_save(uuid, jsonb, text), horsegpt.admin_reply_save(uuid, text, text, text), horsegpt.support_rate(uuid, text, text),
  horsegpt.support_my_rating(uuid), horsegpt.admin_desk_numbers(integer), horsegpt.svc_support_quiet_close() to authenticated;
grant execute on function horsegpt.svc_support_quiet_close() to service_role;

insert into core.node_sources
  (home_table, id_column, key_columns, entity_type, kind, kind_column, label_column, owner_column, owner_relation, private_links, on_demand, description)
values ('support_desk', 'ticket_id', '{ticket_id}', 'document_artifact', 'support_desk', null, null, null, 'belongs_to', true, true, 'What staff added to a ticket, made a node when first looked up'),
       ('support_sort_rules', 'id', '{id}', 'document_artifact', 'support_rule', null, null, null, 'belongs_to', true, true, 'A rule that sorts new tickets, made a node when first looked up')
on conflict (home_table) do nothing;
create trigger support_desk_node after delete on horsegpt.support_desk for each row execute function core.sync_node_trigger();
create trigger support_sort_rules_node after delete on horsegpt.support_sort_rules for each row execute function core.sync_node_trigger();
