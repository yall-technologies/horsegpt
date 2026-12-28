-- Fair decisions: staff can look back at the second looks they answered (asking and answering are the safety fixes' own, 20261226130000);
-- legal letters get a queue; a list of words can stop or flag a post (starts empty and off). Changes no post and no report.
-- Undo: supabase/undo/UNDO_20261228000500_horsegpt_fair_decisions.sql
insert into horsegpt.feature_flags (key, enabled, touches_money, description) values
  ('word_list', false, false, 'Off: no post or comment is checked against the word list.')
on conflict (key) do nothing;
insert into horsegpt.rule_facts (source, rule_key, label) values
  ('switch', 'second_look', 'Second looks at hidden posts and pages'), ('switch', 'word_list', 'Word list for posts and comments')
on conflict (source, rule_key) do nothing;
insert into horsegpt.system_settings (key, value, is_public, owner_only, description, value_kind, min_value, max_value, max_length, nullable, label, category, unit) values
  ('legal_answer_hours', '24'::jsonb, false, false, 'A legal letter waiting longer than this shows as late and raises an alert.', 'integer', 1, 720, null, false, 'Hours to look at a legal letter', 'Support', 'hours')
on conflict (key) do nothing;
insert into horsegpt.setting_definitions (key, app_id, category, value_type, bounds_json, unit, label, help_text, risk_level)
select s.key, 'admin-support', s.category, s.value_kind, jsonb_build_object('min', s.min_value, 'max', s.max_value), s.unit, s.label, s.description, 'low'
  from horsegpt.system_settings s where s.key = 'legal_answer_hours'
on conflict (key) do nothing;

create table if not exists horsegpt.word_list (
  id uuid primary key default gen_random_uuid(),
  words text not null unique check (char_length(btrim(words)) between 2 and 80),
  does text not null check (does in ('stop', 'flag')),
  added_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists idx_word_list_added_by on horsegpt.word_list (added_by);
alter table horsegpt.word_list enable row level security;
alter table horsegpt.word_list force row level security;
revoke all on horsegpt.word_list from public, anon, authenticated;
comment on table horsegpt.word_list is 'Words that stop a post or flag it for staff. Used only while the switch word_list is on.';

-- The second looks staff already answered, newest first. The ones still waiting come from admin_second_looks.
create or replace function horsegpt.admin_second_looks_done()
returns table (id uuid, target_kind text, target_id uuid, reason text, owner_name text, ask_note text, asked_at timestamptz, put_back boolean, staff_note text, decided_by_name text, decided_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not horsegpt.is_admin() then raise exception 'HG_ADMIN_ONLY' using errcode = '42501'; end if;
  return query select h.id, h.target_kind, h.target_id, r.reason, (select a.first_name || ' ' || a.last_name from horsegpt.accounts a where a.user_id = h.owner), h.ask_note, h.asked_at,
      h.status = 'restored', h.decision_note, (select a.first_name || ' ' || a.last_name from horsegpt.accounts a where a.user_id = h.decided_by), h.decided_at
    from horsegpt.hidden_items h join horsegpt.reports r on r.id = h.report_id where h.status in ('restored', 'kept') order by h.decided_at desc limit horsegpt.setting_int('second_looks_rows');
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
    insert into horsegpt.reports (target_kind, target_id, target_owner, reason, note, found_by_check)
    values (v_kind, new.id, (v_row ->> 'author')::uuid, 'inappropriate', 'Flagged by the word list: ' || w.words, true);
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

revoke all on function horsegpt.admin_second_looks_done(),
  horsegpt.admin_legal_list(boolean), horsegpt.admin_legal_set(uuid, text, text), horsegpt.word_check(), horsegpt.admin_words(), horsegpt.admin_word_set(text, text, text) from public, anon, authenticated;
grant execute on function horsegpt.admin_second_looks_done(),
  horsegpt.admin_legal_list(boolean), horsegpt.admin_legal_set(uuid, text, text), horsegpt.admin_words(), horsegpt.admin_word_set(text, text, text) to authenticated;
insert into core.node_sources
  (home_table, id_column, key_columns, entity_type, kind, kind_column, label_column, owner_column, owner_relation, private_links, on_demand, description)
values ('word_list', 'id', '{id}', 'document_artifact', 'word_rule', null, null, null, 'belongs_to', true, true, 'A word that stops or flags a post, made a node when first looked up')
on conflict (home_table) do nothing;
create trigger word_list_node after delete on horsegpt.word_list for each row execute function core.sync_node_trigger();
