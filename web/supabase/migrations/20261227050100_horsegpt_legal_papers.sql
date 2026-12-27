-- DealPapers, the papers: a member fills a contract from the library, sends it to another member, and both sign on Marketplace's paper page. Or it is printed and signed by hand.
-- Papers stay in Marketplace's table dealpapers. made_here marks the ones written by this app; the ones a deal writes are untouched.
-- Undo: supabase/undo/UNDO_20261227050100_horsegpt_legal_papers.sql
alter table horsegpt.dealpapers
  add column if not exists made_here boolean not null default false,
  add column if not exists template_key text references horsegpt.legal_templates (key) on delete set null,
  add column if not exists facts jsonb check (facts is null or (jsonb_typeof(facts) = 'object' and pg_column_size(facts) <= 40000)),
  add column if not exists maker_role text check (char_length(maker_role) <= 40),
  add column if not exists other_role text check (char_length(other_role) <= 40),
  add column if not exists draft_wording boolean not null default false,
  add column if not exists sent_at timestamptz,
  add column if not exists off_at timestamptz,
  add column if not exists hand_signed_on date,
  add column if not exists starts_on date,
  add column if not exists ends_on date,
  add column if not exists notice_on date;
create index if not exists dealpapers_made_idx on horsegpt.dealpapers (owner_id, created_at) where made_here;

-- Every send, and every change to a paper the other side already has, so a daily limit holds however it is done.
create table if not exists horsegpt.legal_sends (
  id uuid primary key default gen_random_uuid(),
  by_user uuid not null references auth.users (id) on delete cascade,
  what text not null check (what in ('paper', 'care_plan')),
  ref_id uuid not null,
  created_at timestamptz not null default now()
);
create index if not exists legal_sends_day_idx on horsegpt.legal_sends (by_user, created_at);
alter table horsegpt.legal_sends enable row level security;
alter table horsegpt.legal_sends force row level security;
revoke all on horsegpt.legal_sends from public, anon, authenticated;
grant select, insert, update, delete on horsegpt.legal_sends to service_role;
comment on table horsegpt.legal_sends is 'Counts papers and care plans sent, for the daily limit. No member reads it.';

-- A paper that isn't sent is its maker's alone, staff included.
create policy dealpapers_unsent on horsegpt.dealpapers as restrictive for select to authenticated
  using (not made_here or sent_at is not null or owner_id = (select auth.uid()));

-- The horse's owner, or a co-owner who may edit its record. A share that only looks can't sell, lease or plan for the whole horse.
create or replace function horsegpt.papers_owns(p_user uuid, p_animal uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from horsegpt.animals a where a.id = p_animal and a.owner_id = p_user)
      or exists (select 1 from horsegpt.horse_ownership_shares h where h.animal_id = p_animal and h.user_id = p_user and h.status = 'active' and h.permission = 'edit');
$$;

-- Counts one send, or refuses it.
create or replace function horsegpt.papers_count_send(p_what text, p_ref uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid());
begin
  perform pg_advisory_xact_lock(hashtextextended('legal_sends:' || v_me::text, 0));
  if (select count(*) from horsegpt.legal_sends s where s.by_user = v_me and s.created_at > now() - interval '1 day') >= horsegpt.setting_int('papers_sends_per_day') then
    raise exception 'HG_DAY_LIMIT: sends' using errcode = '22023';
  end if;
  insert into horsegpt.legal_sends (by_user, what, ref_id) values (v_me, p_what, p_ref);
end $$;

-- Who may be on the other side: another adult member, with no block between the two. A paper for somebody under 18 is made with their parent.
create or replace function horsegpt.papers_other(p_handle text)
returns uuid language plpgsql stable security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); v uuid := horsegpt.member_by_handle(p_handle);
begin
  if v is null or not horsegpt.account_active(v) or horsegpt.blocked_either(v) then raise exception 'HG_NO_MEMBER: other side' using errcode = '22023'; end if;
  if v = v_me then raise exception 'HG_SELF: other side' using errcode = '22023'; end if;
  if horsegpt.is_minor_account(v_me) or horsegpt.is_minor_account(v) or horsegpt.youth_message_rule(v_me, v) <> 'ok' then raise exception 'HG_ADULTS: a parent signs for somebody under 18' using errcode = '42501'; end if;
  return v;
end $$;

-- The words of a paper: the library's text with the blanks filled. A brace typed by a member never becomes a blank.
create or replace function horsegpt.papers_words(p_body text, p_fields jsonb, p_facts jsonb)
returns text language plpgsql immutable set search_path = '' as $$
declare v text := p_body; f jsonb; v_say text; k text;
begin
  for f in select value from jsonb_array_elements(p_fields) loop
    k := f ->> 'key';
    v_say := nullif(btrim(translate(coalesce(p_facts ->> k, ''), '{}', '()')), '');
    v_say := case when v_say is null and (f ->> 'required')::boolean then '__________' when v_say is null then case f ->> 'type' when 'date' then 'no date set' when 'number' then 'an agreed number of' else 'none' end
                  when f ->> 'type' = 'date' then to_char(v_say::date, 'FMMonth FMDD, YYYY')
                  when f ->> 'type' = 'money' then '$' || to_char(v_say::numeric / 100, 'FM999,999,999,990.00')
                  else v_say end;
    v := replace(replace(v, '{' || k || '}.', regexp_replace(v_say, '[.[:space:]]+$', '') || '.'), '{' || k || '}', v_say);
  end loop;
  return v;
end $$;

-- The required blanks still empty, by their label.
create or replace function horsegpt.papers_missing(p_paper uuid)
returns text[] language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(f.value ->> 'label' order by f.ordinality), '{}') from horsegpt.dealpapers d
    join horsegpt.legal_templates t on t.key = d.template_key cross join lateral jsonb_array_elements(t.fields) with ordinality f
   where d.id = p_paper and d.owner_id = (select auth.uid()) and (f.value ->> 'required')::boolean and nullif(btrim(coalesce(d.facts ->> (f.value ->> 'key'), '')), '') is null;
$$;

-- Saves a paper from its form. Only its maker, only until it is signed. When the other side already has it, both names come off and they are told.
create or replace function horsegpt.paper_save(p_id uuid, p_template text, p_animal uuid, p_facts jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); d horsegpt.dealpapers%rowtype; t horsegpt.legal_templates%rowtype; f jsonb; v_facts jsonb := '{}'; v text; k text; v_id uuid; v_body text; v_days integer; v_starts date; v_ends date;
begin
  if not horsegpt.is_member() then raise exception 'HG_NOT_MEMBER: sign in' using errcode = '42501'; end if;
  if horsegpt.is_minor_account(v_me) then raise exception 'HG_ADULTS: a parent makes papers for somebody under 18' using errcode = '42501'; end if;
  if p_id is not null then
    select * into d from horsegpt.dealpapers where id = p_id and made_here and owner_id = v_me for update;
    if d.id is null then raise exception 'HG_NOT_FOUND: paper' using errcode = '22023'; end if;
    if d.status = 'signed' or d.off_at is not null then raise exception 'HG_SIGNED: this paper is finished' using errcode = '22023'; end if;
    if d.sent_at is not null and (not horsegpt.account_active(d.counterparty_id) or horsegpt.blocked_either(d.counterparty_id)) then raise exception 'HG_NO_MEMBER: other side' using errcode = '22023'; end if;
    p_template := d.template_key;
  elsif not (horsegpt.flag_on('app_contracts_legal') and horsegpt.flag_on('papers_library')) then raise exception 'HG_OFF: library' using errcode = '22023';
  else
    perform pg_advisory_xact_lock(hashtextextended('papers_new:' || v_me::text, 0));
    if (select count(*) from horsegpt.dealpapers x where x.owner_id = v_me and x.made_here and x.created_at > now() - interval '1 day') >= horsegpt.setting_int('papers_new_per_day') then raise exception 'HG_DAY_LIMIT: new papers' using errcode = '22023'; end if;
  end if;
  select * into t from horsegpt.legal_templates where key = p_template and (enabled or p_id is not null);
  if t.key is null then raise exception 'HG_NOT_FOUND: template' using errcode = '22023'; end if;
  if t.horse = 'none' then p_animal := null; end if;
  -- A horse goes on a paper only when the maker owns it. Somebody else's is described in words by the person who makes the paper.
  if p_animal is not null and not horsegpt.papers_owns(v_me, p_animal) then raise exception 'HG_NOT_YOURS: horse' using errcode = '42501'; end if;
  for f in select value from jsonb_array_elements(t.fields) loop
    k := f ->> 'key'; v := nullif(btrim(coalesce(p_facts ->> k, '')), '');
    continue when v is null;
    if f ->> 'type' = 'date' then
      if v !~ '^(19|20|21)[0-9]{2}-(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$' then raise exception 'HG_BAD_DATE: %', f ->> 'label' using errcode = '22023'; end if;
      begin v := (v::date)::text; exception when others then raise exception 'HG_BAD_DATE: %', f ->> 'label' using errcode = '22023'; end;
    elsif f ->> 'type' in ('money', 'number') and v !~ '^[0-9]{1,11}$' then raise exception 'HG_BAD_NUMBER: %', f ->> 'label' using errcode = '22023';
    elsif char_length(v) > (case f ->> 'type' when 'long' then 1000 else 200 end) then raise exception 'HG_TOO_LONG: %', f ->> 'label' using errcode = '22023'; end if;
    v_facts := v_facts || jsonb_build_object(k, v);
  end loop;
  v_starts := (v_facts ->> 'starts')::date; v_ends := (v_facts ->> 'ends')::date; v_days := least((v_facts ->> 'notice_days')::bigint, 3650);
  if v_ends < v_starts then raise exception 'HG_BAD_ENDS: it ends before it starts' using errcode = '22023'; end if;
  v_body := horsegpt.papers_words(t.body, t.fields, v_facts);
  if char_length(v_body) > 12000 then raise exception 'HG_TOO_LONG: the paper' using errcode = '22023'; end if;
  if d.sent_at is not null and v_body = d.body and p_animal is not distinct from d.horse_uuid then return d.id; end if;
  if p_id is null then
    insert into horsegpt.dealpapers (owner_id, kind, made_here, template_key, maker_role, other_role, status) values (v_me, t.kind, true, t.key, t.maker_role, t.other_role, 'draft') returning id into v_id;
  else v_id := p_id; end if;
  perform set_config('horsegpt.allow_paper_change', 'on', true);
  update horsegpt.dealpapers set horse_uuid = p_animal, facts = v_facts, title = left(t.name || coalesce(': ' || (select a.name from horsegpt.animals a where a.id = p_animal), ''), 160), body = v_body, draft_wording = t.attorney_ok_on is null,
    starts_on = v_starts, ends_on = v_ends, notice_on = v_ends - v_days, owner_signed = null, owner_signed_at = null, other_signed = null, other_signed_at = null where id = v_id;
  perform set_config('horsegpt.allow_paper_change', 'off', true);
  if d.sent_at is not null then
    perform horsegpt.papers_count_send('paper', v_id);
    perform horsegpt.notify(d.counterparty_id, 'messages', 'paper_changed', 'A paper changed. Read it and sign again', d.title, '/deal-papers/' || v_id, v_me, 'dealpaper', v_id);
  end if;
  return v_id;
end $$;

-- Sends a finished paper to the other member. The words that were read are the words that go.
create or replace function horsegpt.paper_send(p_paper uuid, p_handle text, p_words text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); d horsegpt.dealpapers%rowtype; v_other uuid; v_missing text[];
begin
  select * into d from horsegpt.dealpapers where id = p_paper and made_here and owner_id = v_me for update;
  if d.id is null or not horsegpt.is_member() then raise exception 'HG_NOT_FOUND: paper' using errcode = '22023'; end if;
  if not (horsegpt.flag_on('app_contracts_legal') and horsegpt.flag_on('papers_library')) then raise exception 'HG_OFF: library' using errcode = '22023'; end if;
  if d.status = 'signed' or d.off_at is not null then raise exception 'HG_SIGNED: this paper is finished' using errcode = '22023'; end if;
  if d.sent_at is not null then raise exception 'HG_SENT: already sent' using errcode = '22023'; end if;
  if p_words is distinct from md5(d.body) then raise exception 'HG_CHANGED: the paper changed since you opened it' using errcode = '22023'; end if;
  v_missing := horsegpt.papers_missing(p_paper);
  if cardinality(v_missing) > 0 then raise exception 'HG_MISSING: %', array_to_string(v_missing, ', ') using errcode = '22023'; end if;
  if d.horse_uuid is not null and not horsegpt.papers_owns(v_me, d.horse_uuid) then raise exception 'HG_NOT_YOURS: horse' using errcode = '42501'; end if;
  v_other := horsegpt.papers_other(p_handle);
  perform horsegpt.papers_count_send('paper', p_paper);
  update horsegpt.dealpapers set counterparty_id = v_other, sent_at = now() where id = p_paper;
  perform horsegpt.audit_write('papers.send', 'dealpaper', p_paper::text, null, jsonb_build_object('words', md5(d.body)), null);
  perform horsegpt.notify(v_other, 'messages', 'paper_sent', 'You have a paper to read and sign', d.title, '/deal-papers/' || p_paper, v_me, 'dealpaper', p_paper);
end $$;

-- Signed by hand on a printed copy: its maker writes down the day. Only a paper nobody was sent.
create or replace function horsegpt.paper_hand_signed(p_paper uuid, p_on date)
returns void language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); d horsegpt.dealpapers%rowtype; v_missing text[];
begin
  select * into d from horsegpt.dealpapers where id = p_paper and made_here and owner_id = v_me for update;
  if d.id is null or not horsegpt.is_member() then raise exception 'HG_NOT_FOUND: paper' using errcode = '22023'; end if;
  if d.status = 'signed' or d.off_at is not null then raise exception 'HG_SIGNED: this paper is finished' using errcode = '22023'; end if;
  if d.sent_at is not null then raise exception 'HG_SENT: already sent' using errcode = '22023'; end if;
  if p_on is null or p_on > current_date + 1 or p_on < date '1950-01-01' then raise exception 'HG_BAD_DATE: the day it was signed' using errcode = '22023'; end if;
  v_missing := horsegpt.papers_missing(p_paper);
  if cardinality(v_missing) > 0 then raise exception 'HG_MISSING: %', array_to_string(v_missing, ', ') using errcode = '22023'; end if;
  update horsegpt.dealpapers set status = 'signed', signed_at = now(), hand_signed_on = p_on where id = p_paper;
end $$;

-- Before anybody has finished it: a draft goes away, and a sent paper is called off by either side.
create or replace function horsegpt.paper_off(p_paper uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); d horsegpt.dealpapers%rowtype;
begin
  select * into d from horsegpt.dealpapers where id = p_paper and made_here and (owner_id = v_me or (counterparty_id = v_me and sent_at is not null)) for update;
  if d.id is null or not horsegpt.is_member() then raise exception 'HG_NOT_FOUND: paper' using errcode = '22023'; end if;
  if d.status = 'signed' or d.off_at is not null then raise exception 'HG_SIGNED: this paper is finished' using errcode = '22023'; end if;
  if d.sent_at is null then delete from horsegpt.dealpapers where id = p_paper; return 'deleted'; end if;
  update horsegpt.dealpapers set off_at = now() where id = p_paper;
  perform horsegpt.notify(case when v_me = d.owner_id then d.counterparty_id else d.owner_id end, 'messages', 'paper_off', 'A paper was called off', d.title, '/deal-papers/' || p_paper, v_me, 'dealpaper', p_paper);
  return 'off';
end $$;

-- The day a signed paper ends, and the last day to give notice, on each side's own private calendar with a reminder.
create or replace function horsegpt.papers_calendar(p_paper uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare d horsegpt.dealpapers%rowtype; r record; v_ev uuid;
begin
  select * into d from horsegpt.dealpapers where id = p_paper;
  for r in select u.who, x.kind, x.title, x.on_day from (values (d.owner_id), (d.counterparty_id)) u (who)
             cross join (values ('paper_ends', 'Paper ends: ', d.ends_on), ('paper_notice', 'Last day to give notice: ', case when d.notice_on < d.ends_on then d.notice_on end)) x (kind, title, on_day)
            where u.who is not null and x.on_day >= current_date and horsegpt.account_active(u.who) loop
    insert into horsegpt.calendar_events (created_by, area_code, kind, title, starts_at, all_day, visibility, source_table, source_id)
    values (r.who, 'documents', r.kind, left(r.title || coalesce(d.title, 'Paper'), 200), r.on_day::timestamp at time zone 'UTC', true, 'private', 'dealpapers', d.id) returning id into v_ev;
    insert into horsegpt.event_reminders (event_id, user_id, minutes_before) values (v_ev, r.who, horsegpt.setting_int('papers_remind_days') * 1440) on conflict do nothing;
  end loop;
end $$;

-- Marketplace's sign and terms functions work on any paper. On one made here they hold only while it is sent and still open, and nobody but its maker changes it.
create or replace function horsegpt.papers_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_own boolean := coalesce(current_setting('horsegpt.allow_paper_change', true), 'off') = 'on';
begin
  if (new.owner_signed is not null and old.owner_signed is null) or (new.other_signed is not null and old.other_signed is null) then
    if new.sent_at is null or new.off_at is not null then raise exception 'HG_NOT_SENT: this paper is not open for signing' using errcode = '22023'; end if;
    -- the horse may have been sold since the paper was sent. Sold to the other side of this same paper is fine.
    if new.horse_uuid is not null and not horsegpt.papers_owns(new.owner_id, new.horse_uuid) and not coalesce(horsegpt.papers_owns(new.counterparty_id, new.horse_uuid), false) then
      raise exception 'HG_HORSE_MOVED: the horse has another owner now' using errcode = '22023';
    end if;
  end if;
  if not v_own and ((old.owner_signed is not null and new.owner_signed is null) or (old.other_signed is not null and new.other_signed is null)
     or new.terms is distinct from old.terms or new.liens is distinct from old.liens or new.body is distinct from old.body) then
    raise exception 'HG_MAKER_ONLY: only the person who made this paper changes it' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger dealpapers_guard before update on horsegpt.dealpapers for each row when (old.made_here) execute function horsegpt.papers_guard();
create or replace function horsegpt.papers_signed()
returns trigger language plpgsql security definer set search_path = '' as $$
begin perform horsegpt.papers_calendar(new.id); return null; end $$;
create trigger dealpapers_signed after update of status on horsegpt.dealpapers for each row when (new.made_here and new.status = 'signed' and old.status <> 'signed') execute function horsegpt.papers_signed();

-- When somebody deletes their account, a signed paper stays for the other side. What nobody else has goes.
create or replace function horsegpt.papers_left()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  delete from horsegpt.dealpapers d where d.made_here and old.user_id in (d.owner_id, d.counterparty_id)
     and (d.status <> 'signed' or not exists (select 1 from horsegpt.accounts a where a.user_id <> old.user_id and a.user_id in (d.owner_id, d.counterparty_id)));
  return null;
end $$;
create trigger accounts_papers_left after delete on horsegpt.accounts for each row execute function horsegpt.papers_left();

revoke all on function horsegpt.papers_owns(uuid, uuid), horsegpt.papers_count_send(text, uuid), horsegpt.papers_other(text), horsegpt.papers_words(text, jsonb, jsonb), horsegpt.papers_missing(uuid), horsegpt.paper_save(uuid, text, uuid, jsonb), horsegpt.paper_send(uuid, text, text),
  horsegpt.paper_hand_signed(uuid, date), horsegpt.paper_off(uuid), horsegpt.papers_calendar(uuid), horsegpt.papers_guard(), horsegpt.papers_signed(), horsegpt.papers_left() from public, anon, authenticated;
grant execute on function horsegpt.papers_missing(uuid), horsegpt.paper_save(uuid, text, uuid, jsonb), horsegpt.paper_send(uuid, text, text), horsegpt.paper_hand_signed(uuid, date), horsegpt.paper_off(uuid) to authenticated, service_role;

insert into core.node_sources (home_table, id_column, key_columns, entity_type, kind, kind_column, label_column, owner_column, owner_relation, private_links, on_demand, description) values
  ('legal_sends', 'id', '{id}', 'document_artifact', 'legal_send', null, null, 'by_user', 'belongs_to', true, true, 'One count toward the daily limit on papers sent, made a node when first looked up')
on conflict (home_table) do nothing;
create trigger legal_sends_node after delete on horsegpt.legal_sends for each row execute function core.sync_node_trigger();
