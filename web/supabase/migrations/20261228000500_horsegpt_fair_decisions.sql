-- Fair decisions: a member is told when something of theirs is hidden and can ask for a second look; legal letters get a queue;
-- a list of words can stop or flag a post (starts empty and off). Changes no post and no report.
-- Undo: supabase/undo/UNDO_20261228000500_horsegpt_fair_decisions.sql
insert into horsegpt.feature_flags (key, enabled, touches_money, description) values
  ('second_looks', true, false, 'Off: members aren''t told when something of theirs is hidden and can''t ask for a second look.'),
  ('word_list', false, false, 'Off: no post or comment is checked against the word list.')
on conflict (key) do nothing;
insert into horsegpt.rule_facts (source, rule_key, label) values
  ('switch', 'second_looks', 'Second looks at hidden posts and pages'), ('switch', 'word_list', 'Word list for posts and comments')
on conflict (source, rule_key) do nothing;
insert into horsegpt.system_settings (key, value, is_public, owner_only, description, value_kind, min_value, max_value, max_length, nullable, label, category, unit) values
  ('second_look_days', '30'::jsonb, false, false, 'How long a member can ask for a second look after something of theirs was hidden.', 'integer', 1, 365, null, false, 'Days to ask for a second look', 'Support', 'days'),
  ('legal_answer_hours', '24'::jsonb, false, false, 'A legal letter waiting longer than this shows as late and raises an alert.', 'integer', 1, 720, null, false, 'Hours to look at a legal letter', 'Support', 'hours')
on conflict (key) do nothing;
insert into horsegpt.setting_definitions (key, app_id, category, value_type, bounds_json, unit, label, help_text, risk_level)
select s.key, 'admin-support', s.category, s.value_kind, jsonb_build_object('min', s.min_value, 'max', s.max_value), s.unit, s.label, s.description, 'low'
  from horsegpt.system_settings s where s.key in ('second_look_days', 'legal_answer_hours')
on conflict (key) do nothing;

create table if not exists horsegpt.second_looks (
  id uuid primary key default gen_random_uuid(),
  report_id uuid not null unique references horsegpt.reports(id) on delete cascade,
  member_id uuid not null references auth.users(id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 3 and 1000),
  status text not null default 'open' check (status in ('open', 'put_back', 'kept')),
  answer text check (char_length(answer) <= 500),
  decided_by uuid references auth.users(id) on delete set null,
  decided_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists idx_second_looks_member_id on horsegpt.second_looks (member_id);
create index if not exists idx_second_looks_decided_by on horsegpt.second_looks (decided_by);
create index if not exists idx_second_looks_open on horsegpt.second_looks (created_at) where status = 'open';
create table if not exists horsegpt.word_list (
  id uuid primary key default gen_random_uuid(),
  words text not null unique check (char_length(btrim(words)) between 2 and 80),
  does text not null check (does in ('stop', 'flag')),
  added_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists idx_word_list_added_by on horsegpt.word_list (added_by);
alter table horsegpt.second_looks enable row level security;
alter table horsegpt.second_looks force row level security;
alter table horsegpt.word_list enable row level security;
alter table horsegpt.word_list force row level security;
revoke all on horsegpt.second_looks, horsegpt.word_list from public, anon, authenticated;
comment on table horsegpt.second_looks is 'A member asking staff to look again at something that was hidden. One a decision.';
comment on table horsegpt.word_list is 'Words that stop a post or flag it for staff. Used only while the switch word_list is on.';

-- The kinds a second look can put back up. A whole member and private messages are not among them.
create or replace function horsegpt.second_look_can(p_kind text)
returns boolean language sql immutable set search_path = '' as $$
  select coalesce(p_kind in ('profile', 'animal', 'post', 'comment', 'group', 'group_post', 'meet_profile', 'barn_announcement'), false);
$$;

create or replace function horsegpt.hidden_tell_owner()
returns trigger language plpgsql security definer set search_path = '' as $$
declare r horsegpt.reports%rowtype;
begin
  if new.action <> 'hide' or not horsegpt.flag_on('second_looks') then return new; end if;
  select * into r from horsegpt.reports where id = new.report_id;
  -- In a private chat only the people in it can report, so a note to the sender would name the one who did.
  if r.target_kind in ('message', 'group_message') then return new; end if;
  -- Several reports on one item close together: one note, not one a report.
  if r.target_owner is null or exists (select 1 from horsegpt.notifications n where n.user_id = r.target_owner and n.ref_id = r.target_id and n.kind = 'item_hidden' and n.created_at > now() - interval '10 minutes') then return new; end if;
  perform horsegpt.notify(r.target_owner, 'safety', 'item_hidden', 'Something of yours was hidden', 'Staff looked at a report and hid it from other members. If you think that is wrong, '
    || case when horsegpt.second_look_can(r.target_kind) then 'ask for a second look.' else 'email support@horsegpt.com.' end, '/support/hidden', null, 'report', r.target_id);
  return new;
end $$;
create trigger report_actions_tell_owner after insert on horsegpt.report_actions for each row execute function horsegpt.hidden_tell_owner();

-- A member's own things that staff hid, and whether a second look was asked for. One that was put back stays listed,
-- with the answer. Never says who reported it, and leaves out private messages, where that would give the person away.
create or replace function horsegpt.my_hidden_items()
returns table (report_id uuid, target_kind text, label text, reason text, hidden_at timestamptz, can_ask boolean, look_status text, look_answer text)
language sql stable security definer set search_path = '' as $$
  select distinct on (r.target_kind, r.target_id) r.id, r.target_kind,
         case r.target_kind when 'animal' then (select a.name from horsegpt.animals a where a.id = r.target_id) when 'profile' then (select p.name from horsegpt.profiles p where p.id = r.target_id)
              when 'post' then (select left(p.body, 120) from horsegpt.posts p where p.id = r.target_id) when 'comment' then (select left(c.body, 120) from horsegpt.post_comments c where c.id = r.target_id) end,
         r.reason, r.resolved_at,
         r.status = 'hidden' and horsegpt.second_look_can(r.target_kind) and horsegpt.flag_on('second_looks') and s.id is null and r.resolved_at > now() - make_interval(days => horsegpt.setting_int('second_look_days')), s.status, s.answer
    from horsegpt.reports r left join horsegpt.second_looks s on s.report_id in (select o.id from horsegpt.reports o where o.target_kind = r.target_kind and o.target_id = r.target_id and o.resolved_at = r.resolved_at)
   where r.target_owner = (select auth.uid()) and r.target_kind not in ('message', 'group_message') and (r.status = 'hidden' or s.status = 'put_back') and horsegpt.is_member()
   order by r.target_kind, r.target_id, r.resolved_at desc, s.created_at desc nulls last;
$$;

create or replace function horsegpt.second_look_ask(p_report uuid, p_body text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from horsegpt.my_hidden_items() i where i.report_id = p_report and i.can_ask) then raise exception 'HG_NOT_OPEN: a second look can''t be asked for here' using errcode = '42501'; end if;
  insert into horsegpt.second_looks (report_id, member_id, body) values (p_report, (select auth.uid()), btrim(p_body));
end $$;

create or replace function horsegpt.admin_second_looks(p_open boolean default true)
returns table (id uuid, report_id uuid, target_kind text, target_label text, target_href text, member_name text, reason text, hidden_by_me boolean, hidden_by_name text, hidden_note text,
               body text, status text, answer text, created_at timestamptz, decided_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not horsegpt.is_admin() then raise exception 'HG_ADMIN_ONLY' using errcode = '42501'; end if;
  return query
    select s.id, r.id, r.target_kind, q.target_label, q.target_href, (select a.first_name || ' ' || a.last_name from horsegpt.accounts a where a.user_id = s.member_id), r.reason,
           r.resolved_by = (select auth.uid()), (select a.first_name || ' ' || a.last_name from horsegpt.accounts a where a.user_id = r.resolved_by),
           (select ra.note from horsegpt.report_actions ra where ra.report_id = r.id order by ra.acted_at desc limit 1), s.body, s.status, s.answer, s.created_at, s.decided_at
      from horsegpt.second_looks s join horsegpt.reports r on r.id = s.report_id left join horsegpt.admin_reports('hidden') q on q.id = r.id
     where (s.status = 'open') = coalesce(p_open, true) order by s.created_at limit 200;
end $$;

-- Somebody else than the one who hid it decides, unless that is the Owner.
create or replace function horsegpt.admin_second_look_decide(p_id uuid, p_put_back boolean, p_answer text)
returns void language plpgsql security definer set search_path = '' as $$
declare s horsegpt.second_looks%rowtype; r horsegpt.reports%rowtype;
begin
  if not horsegpt.is_admin() then raise exception 'HG_ADMIN_ONLY' using errcode = '42501'; end if;
  if p_put_back is null or char_length(btrim(coalesce(p_answer, ''))) < horsegpt.audit_reason_min() then raise exception 'HG_REASON: tell the member why' using errcode = '22023'; end if;
  select * into s from horsegpt.second_looks where id = p_id for update;
  if not found or s.status <> 'open' then raise exception 'HG_NOT_OPEN' using errcode = '22023'; end if;
  select * into r from horsegpt.reports where id = s.report_id;
  if r.resolved_by = (select auth.uid()) and not horsegpt.is_owner() then raise exception 'HG_NOT_ALLOWED: somebody else looks at your own decision' using errcode = '42501'; end if;
  if p_put_back then
    perform set_config('horsegpt.allow_hide', 'on', true);
    case r.target_kind
      when 'profile' then update horsegpt.profiles set hidden_at = null, hidden_by = null where id = r.target_id;
      when 'animal' then update horsegpt.animals set hidden_at = null, hidden_by = null where id = r.target_id;
      when 'post' then update horsegpt.posts set hidden_at = null, hidden_by = null where id = r.target_id;
      when 'comment' then update horsegpt.post_comments set hidden_at = null, hidden_by = null where id = r.target_id;
      when 'group' then update horsegpt.groups set hidden_at = null, hidden_by = null where id = r.target_id;
      when 'group_post' then update horsegpt.group_posts set hidden_at = null, hidden_by = null where id = r.target_id;
      when 'meet_profile' then update horsegpt.meet_profiles set hidden_at = null, hidden_by = null where user_id = r.target_id;
      when 'barn_announcement' then update horsegpt.barn_announcements set hidden_at = null, hidden_by = null where id = r.target_id;
      else raise exception 'HG_NOT_ALLOWED: this kind can''t be put back here' using errcode = '22023';
    end case;
    perform set_config('horsegpt.allow_hide', 'off', true);
    update horsegpt.reports set status = 'no_action' where target_kind = r.target_kind and target_id = r.target_id and status = 'hidden';
  end if;
  update horsegpt.second_looks set status = case when p_put_back then 'put_back' else 'kept' end, answer = left(btrim(p_answer), 500), decided_by = (select auth.uid()), decided_at = now() where id = p_id;
  perform horsegpt.audit_write('report.' || case when p_put_back then 'put_back' else 'kept' end, 'report', r.id::text, null, jsonb_build_object('second_look', p_id), p_answer);
  perform horsegpt.notify(s.member_id, 'safety', 'second_look_done', case when p_put_back then 'It is back up' else 'We looked again and kept it hidden' end, left(btrim(p_answer), 500), '/support/hidden', null, 'second_look', p_id);
end $$;

create or replace function horsegpt.admin_legal_list(p_open boolean default true)
returns table (id uuid, kind text, email text, payload jsonb, status text, member_no bigint, late boolean, created_at timestamptz, handled_at timestamptz, admin_note text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not horsegpt.is_admin() then raise exception 'HG_ADMIN_ONLY' using errcode = '42501'; end if;
  return query select l.id, l.kind, l.email, l.payload, l.status, (select a.member_no::bigint from horsegpt.accounts a where a.user_id = l.submitted_by),
      l.status in ('new', 'confirmed') and l.created_at < now() - make_interval(hours => horsegpt.setting_int('legal_answer_hours')), l.created_at, l.handled_at, l.admin_note
    from horsegpt.legal_requests l where (l.status in ('new', 'confirmed', 'in_review')) = coalesce(p_open, true) order by l.created_at limit 300;
end $$;
create or replace function horsegpt.admin_legal_set(p_id uuid, p_status text, p_note text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_was horsegpt.legal_requests%rowtype;
begin
  if not horsegpt.is_admin() then raise exception 'HG_ADMIN_ONLY' using errcode = '42501'; end if;
  if p_status is null or p_status not in ('in_review', 'done', 'refused', 'spam') then raise exception 'HG_BAD_VALUE: status' using errcode = '22023'; end if;
  if char_length(btrim(coalesce(p_note, ''))) < horsegpt.audit_reason_min() then raise exception 'HG_REASON: write what was done' using errcode = '22023'; end if;
  select * into v_was from horsegpt.legal_requests where id = p_id for update;
  if not found then raise exception 'HG_NOT_FOUND: letter' using errcode = '22023'; end if;
  update horsegpt.legal_requests set status = p_status, admin_note = left(btrim(p_note), 1000), handled_at = case when p_status = 'in_review' then null else now() end where id = p_id;
  perform horsegpt.audit_write('legal.' || p_status, 'legal_request', p_id::text, jsonb_build_object('status', v_was.status), jsonb_build_object('status', p_status), p_note);
end $$;

create or replace function horsegpt.word_check()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_row jsonb := to_jsonb(new); v_text text; w record; v_kind text := case tg_table_name when 'posts' then 'post' when 'post_comments' then 'comment' else 'group_post' end;
begin
  if not horsegpt.flag_on('word_list') then return new; end if;
  v_text := ' ' || regexp_replace(lower(coalesce(v_row ->> 'body', '')), '[^[:alnum:]'']+', ' ', 'g') || ' ';
  for w in select x.words, x.does from horsegpt.word_list x where position(' ' || regexp_replace(lower(btrim(x.words)), '[^[:alnum:]'']+', ' ', 'g') || ' ' in v_text) > 0 order by x.does desc loop
    if w.does = 'stop' then raise exception 'HG_WORDS: that has words this community doesn''t allow' using errcode = '22023'; end if;
    -- One open flag a post is enough, however often it is changed.
    if exists (select 1 from horsegpt.reports r where r.target_kind = v_kind and r.target_id = new.id and r.status = 'open' and r.reporter is null and starts_with(r.note, 'Flagged by the word list: ')) then return new; end if;
    insert into horsegpt.reports (target_kind, target_id, target_owner, reason, note)
    values (v_kind, new.id, (v_row ->> 'author')::uuid, 'inappropriate', 'Flagged by the word list: ' || w.words);
    return new;
  end loop;
  return new;
end $$;
create trigger posts_word_check after insert or update of body on horsegpt.posts for each row execute function horsegpt.word_check();
create trigger post_comments_word_check after insert or update of body on horsegpt.post_comments for each row execute function horsegpt.word_check();
create trigger group_posts_word_check after insert or update of body on horsegpt.group_posts for each row execute function horsegpt.word_check();

create or replace function horsegpt.admin_words()
returns table (id uuid, words text, does text, created_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not horsegpt.is_admin() then raise exception 'HG_ADMIN_ONLY' using errcode = '42501'; end if;
  return query select w.id, w.words, w.does, w.created_at from horsegpt.word_list w order by w.words;
end $$;
create or replace function horsegpt.admin_word_set(p_words text, p_does text, p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_words text := lower(btrim(coalesce(p_words, ''))); v_was text;
begin
  if not horsegpt.is_admin() then raise exception 'HG_ADMIN_ONLY' using errcode = '42501'; end if;
  if char_length(btrim(coalesce(p_reason, ''))) < horsegpt.audit_reason_min() then raise exception 'HG_REASON: write why' using errcode = '22023'; end if;
  if p_does is null or p_does not in ('stop', 'flag', 'remove') then raise exception 'HG_BAD_VALUE: stop, flag or remove' using errcode = '22023'; end if;
  select w.does into v_was from horsegpt.word_list w where w.words = v_words;
  if p_does = 'remove' then delete from horsegpt.word_list where words = v_words;
  else insert into horsegpt.word_list (words, does, added_by) values (v_words, p_does, (select auth.uid())) on conflict (words) do update set does = excluded.does; end if;
  perform horsegpt.audit_write('words.' || p_does, 'word_list', v_words, case when v_was is null then null else jsonb_build_object('does', v_was) end, jsonb_build_object('does', p_does), p_reason);
end $$;

revoke all on function horsegpt.second_look_can(text), horsegpt.hidden_tell_owner(), horsegpt.my_hidden_items(), horsegpt.second_look_ask(uuid, text), horsegpt.admin_second_looks(boolean), horsegpt.admin_second_look_decide(uuid, boolean, text),
  horsegpt.admin_legal_list(boolean), horsegpt.admin_legal_set(uuid, text, text), horsegpt.word_check(), horsegpt.admin_words(), horsegpt.admin_word_set(text, text, text) from public, anon, authenticated;
grant execute on function horsegpt.my_hidden_items(), horsegpt.second_look_ask(uuid, text), horsegpt.admin_second_looks(boolean), horsegpt.admin_second_look_decide(uuid, boolean, text),
  horsegpt.admin_legal_list(boolean), horsegpt.admin_legal_set(uuid, text, text), horsegpt.admin_words(), horsegpt.admin_word_set(text, text, text) to authenticated;
insert into core.node_sources
  (home_table, id_column, key_columns, entity_type, kind, kind_column, label_column, owner_column, owner_relation, private_links, on_demand, description)
values ('second_looks', 'id', '{id}', 'document_artifact', 'second_look', null, null, null, 'belongs_to', true, true, 'A member asking for a second look, made a node when first looked up'),
       ('word_list', 'id', '{id}', 'document_artifact', 'word_rule', null, null, null, 'belongs_to', true, true, 'A word that stops or flags a post, made a node when first looked up')
on conflict (home_table) do nothing;
create trigger second_looks_node after delete on horsegpt.second_looks for each row execute function core.sync_node_trigger();
create trigger word_list_node after delete on horsegpt.word_list for each row execute function core.sync_node_trigger();
