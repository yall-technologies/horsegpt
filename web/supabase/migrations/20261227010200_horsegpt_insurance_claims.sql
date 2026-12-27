-- StableCover, the claim: a clock that starts from a care record, telling the insurer or the agent, the claim packet and a private link to it. Builds on Money's money_claims.
-- Undo: supabase/undo/UNDO_20261227010200_horsegpt_insurance_claims.sql
alter table horsegpt.money_claims add column if not exists claim_no text check (char_length(claim_no) <= 60);
alter table horsegpt.money_claims add column if not exists packet_note text check (char_length(packet_note) <= 2000);
grant update (claim_no, packet_note), insert (claim_no) on horsegpt.money_claims to authenticated;

create table if not exists horsegpt.stablecover_clocks (
  id uuid primary key default gen_random_uuid(),
  policy_id uuid not null references horsegpt.stablecover_policies (id) on delete cascade,
  created_by uuid not null references auth.users (id) on delete cascade,
  care_record_id uuid references horsegpt.care_records (id) on delete set null,
  claim_id uuid references horsegpt.money_claims (id) on delete set null,
  what text not null check (char_length(btrim(what)) between 1 and 200),
  started_at timestamptz not null,
  due_at timestamptz not null check (due_at > started_at),
  agent_told_at timestamptz,
  told_at timestamptz,
  told_how text check (told_how in ('phone', 'email', 'online', 'agent')),
  closed_at timestamptz,
  created_at timestamptz not null default now()
);
create unique index if not exists stablecover_clocks_record_key on horsegpt.stablecover_clocks (policy_id, care_record_id) where care_record_id is not null;
create index if not exists stablecover_clocks_open_idx on horsegpt.stablecover_clocks (policy_id, due_at) where told_at is null and closed_at is null;
create index if not exists stablecover_clocks_by_idx on horsegpt.stablecover_clocks (created_by);
create index if not exists stablecover_clocks_care_idx on horsegpt.stablecover_clocks (care_record_id) where care_record_id is not null;
create index if not exists stablecover_clocks_claim_idx on horsegpt.stablecover_clocks (claim_id) where claim_id is not null;
comment on table horsegpt.stablecover_clocks is 'How long a member has to tell an insurer that something happened.';

create table if not exists horsegpt.stablecover_packet_items (
  id uuid primary key default gen_random_uuid(),
  claim_id uuid not null references horsegpt.money_claims (id) on delete cascade,
  created_by uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('care', 'cost', 'paper')),
  ref_id uuid not null,
  from_horse uuid,
  happened_on date,
  title text not null check (char_length(title) <= 300),
  words text check (char_length(words) <= 4000),
  amount_cents bigint,
  position smallint not null default 0,
  created_at timestamptz not null default now(),
  unique (claim_id, kind, ref_id)
);
create index if not exists stablecover_packet_items_by_idx on horsegpt.stablecover_packet_items (created_by);
comment on table horsegpt.stablecover_packet_items is 'What a member put in a claim packet, copied as it read that day.';
comment on column horsegpt.stablecover_packet_items.from_horse is 'The horse a copied care record was about, so the copy can be guarded after the record is gone. Not a link to it.';

create table if not exists horsegpt.stablecover_packet_links (
  id uuid primary key default gen_random_uuid(),
  claim_id uuid not null references horsegpt.money_claims (id) on delete cascade,
  created_by uuid not null references auth.users (id) on delete cascade,
  code_hash text not null unique,
  sent_by text not null,
  ends_at timestamptz not null,
  opened_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists stablecover_packet_links_claim_idx on horsegpt.stablecover_packet_links (claim_id);
create index if not exists stablecover_packet_links_by_idx on horsegpt.stablecover_packet_links (created_by);
comment on table horsegpt.stablecover_packet_links is 'A private link to one claim packet. Only a fingerprint of the code is kept.';

create or replace function horsegpt.cover_claim_mine(p_claim uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from horsegpt.money_claims c where c.id = p_claim and horsegpt.cover_mine(c.policy_id));
$$;

-- Whether a person may read a copied care record: they wrote the record, or may read it today. Once the record is gone, only the horse's owner may.
create or replace function horsegpt.cover_care_open(p_user uuid, p_record uuid, p_horse uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select r.created_by = p_user or horsegpt._horse_can(p_user, r.animal_id, r.area_code, false) from horsegpt.care_records r where r.id = p_record), horsegpt.cover_owns(p_user, p_horse));
$$;
-- Whether a copied care record may go to somebody outside the app for this person: the horse is theirs, and they may read the record.
create or replace function horsegpt.cover_care_sendable(p_user uuid, p_record uuid, p_horse uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select horsegpt.cover_owns(p_user, coalesce((select r.animal_id from horsegpt.care_records r where r.id = p_record), p_horse)) and horsegpt.cover_care_open(p_user, p_record, p_horse);
$$;
create or replace function horsegpt.cover_item_mine(p_claim uuid, p_kind text, p_ref uuid, p_horse uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select horsegpt.cover_claim_mine(p_claim) and (p_kind <> 'care' or horsegpt.cover_care_open((select auth.uid()), p_ref, p_horse));
$$;

alter table horsegpt.stablecover_clocks enable row level security;
alter table horsegpt.stablecover_clocks force row level security;
alter table horsegpt.stablecover_packet_items enable row level security;
alter table horsegpt.stablecover_packet_items force row level security;
alter table horsegpt.stablecover_packet_links enable row level security;
alter table horsegpt.stablecover_packet_links force row level security;
create policy stablecover_clocks_read on horsegpt.stablecover_clocks for select to authenticated using (horsegpt.cover_mine(policy_id));
create policy stablecover_packet_items_read on horsegpt.stablecover_packet_items for select to authenticated using (horsegpt.cover_item_mine(claim_id, kind, ref_id, from_horse));
create policy stablecover_packet_links_read on horsegpt.stablecover_packet_links for select to authenticated using (horsegpt.cover_claim_mine(claim_id));
revoke all on horsegpt.stablecover_clocks, horsegpt.stablecover_packet_items, horsegpt.stablecover_packet_links from public, anon, authenticated;
grant select on horsegpt.stablecover_clocks, horsegpt.stablecover_packet_items to authenticated;
grant select (id, claim_id, created_by, ends_at, opened_at, created_at) on horsegpt.stablecover_packet_links to authenticated;
grant select, insert, update, delete on horsegpt.stablecover_clocks, horsegpt.stablecover_packet_items, horsegpt.stablecover_packet_links to service_role;
create trigger stablecover_clocks_node after delete on horsegpt.stablecover_clocks for each row execute function core.sync_node_trigger();
create trigger stablecover_packet_items_node after delete on horsegpt.stablecover_packet_items for each row execute function core.sync_node_trigger();
create trigger stablecover_packet_links_node after delete on horsegpt.stablecover_packet_links for each row execute function core.sync_node_trigger();

-- Starts one clock: how long there is, the calendar item with its reminder, and a notice. Inside the app only.
create or replace function horsegpt.cover_clock_put(p_policy uuid, p_what text, p_started timestamptz, p_record uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare s horsegpt.stablecover_policies%rowtype; v_who uuid; v_hours integer; v_word text; v_id uuid; v_ev uuid; v_due timestamptz; v_horse text;
begin
  select * into s from horsegpt.stablecover_policies where id = p_policy;
  v_who := horsegpt.money_keeper(s.owner_id, s.barn_id);
  v_word := horsegpt.cover_word('insurance_carriers', s.company);
  v_hours := coalesce(s.notice_hours, case when v_word ~ '^[0-9]{1,4}$' and v_word::integer > 0 then v_word::integer end, horsegpt.setting_int('insurance_notice_hours'), 24);
  v_due := p_started + make_interval(hours => v_hours);
  insert into horsegpt.stablecover_clocks (policy_id, created_by, care_record_id, what, started_at, due_at) values (p_policy, v_who, p_record, left(btrim(p_what), 200), p_started, v_due)
    on conflict do nothing returning id into v_id;
  if v_id is null then return null; end if;
  select coalesce(nullif(btrim(a.barn_name), ''), a.name) into v_horse from horsegpt.animals a where a.id = s.horse_uuid;
  insert into horsegpt.calendar_events (created_by, area_code, kind, title, starts_at, all_day, visibility, source_table, source_id)
  values (v_who, 'money', 'insurance_notice', left('Tell your insurer: ' || coalesce(v_horse || ', ', '') || btrim(p_what), 200), v_due, false, 'private', 'stablecover_clocks', v_id) returning id into v_ev;
  insert into horsegpt.event_reminders (event_id, user_id, minutes_before) values (v_ev, v_who, coalesce(horsegpt.setting_int('insurance_clock_remind_hours'), 4) * 60) on conflict do nothing;
  perform horsegpt.notify(v_who, 'reminders', 'insurance_clock', left('Tell your insurer about ' || coalesce(v_horse, 'this') || ': ' || btrim(p_what), 200),
    'Many policies want a call right away, and a late call can cost you the claim. Open StableCover for the number.', '/insurance', null, 'stablecover_clock', v_id);
  return v_id;
end $$;

-- A care record with a claim word starts the clock on that horse's policies, for a keeper who may see the horse's health records. A care record always saves, whatever happens here.
create or replace function horsegpt.cover_from_care()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_text text; v_hit text; s record;
begin
  if new.animal_id is null or new.occurred_on > current_date + 1 or not horsegpt.flag_on('insurance_clock') or not horsegpt.flag_on('app_insurance')
     or new.occurred_on < current_date - coalesce(horsegpt.setting_int('insurance_clock_back_days'), 7) then return null; end if;
  if not exists (select 1 from horsegpt.stablecover_policies p where p.horse_uuid = new.animal_id) then return null; end if;
  select lower(coalesce(new.title, '')) || ' ' || coalesce((select string_agg(lower(d.value #>> '{}'), ' ') from jsonb_each(new.details) d where jsonb_typeof(d.value) = 'string'), '') into v_text;
  select btrim(w) into v_hit from horsegpt.system_settings t, regexp_split_to_table(t.value #>> '{}', ';') w
   where t.key = 'insurance_clock_words' and btrim(w) <> '' and v_text ~ ('\m' || regexp_replace(lower(btrim(w)), '([^[:alnum:][:space:]])', '\\\1', 'g') || '\M') limit 1;
  if v_hit is null then return null; end if;
  for s in select p.id from horsegpt.stablecover_policies p
            where p.horse_uuid = new.animal_id and p.status = 'bound' and coalesce(p.starts_on, new.occurred_on) <= new.occurred_on and coalesce(p.ends_on, new.occurred_on) >= new.occurred_on
              and exists (select 1 from horsegpt.system_settings t, regexp_split_to_table(t.value #>> '{}', ';') k where t.key = 'insurance_clock_kinds' and btrim(k) = coalesce(p.kind_key, p.kind))
              and horsegpt._horse_can(horsegpt.money_keeper(p.owner_id, p.barn_id), new.animal_id, new.area_code, false)
              and not exists (select 1 from horsegpt.stablecover_clocks c where c.policy_id = p.id and (c.care_record_id = new.id or (c.told_at is null and c.closed_at is null and c.started_at > now() - interval '2 days'))) loop
    -- A record for an earlier day counts from midday, because the hour isn't known.
    perform horsegpt.cover_clock_put(s.id, initcap(v_hit), least(now(), new.occurred_on::timestamp at time zone 'UTC' + interval '18 hours'), new.id);
  end loop;
  return null;
exception when others then
  raise warning 'insurance clock did not start: %', sqlerrm;
  return null;
end $$;
create trigger care_records_insurance after insert or update of title, details, occurred_on on horsegpt.care_records for each row execute function horsegpt.cover_from_care();

-- The calendar item goes or closes with its clock, also when the policy is removed.
create or replace function horsegpt.cover_clock_calendar()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'DELETE' then delete from horsegpt.calendar_events where source_table = 'stablecover_clocks' and source_id = old.id and status = 'open';
  elsif (new.told_at is not null or new.closed_at is not null) and old.told_at is null and old.closed_at is null then
    update horsegpt.calendar_events set status = 'done', done_at = now(), done_by = (select auth.uid()) where source_table = 'stablecover_clocks' and source_id = new.id and status = 'open';
  end if;
  return null;
end $$;
create trigger stablecover_clocks_calendar after update or delete on horsegpt.stablecover_clocks for each row execute function horsegpt.cover_clock_calendar();

create or replace function horsegpt.cover_clock_start(p_policy uuid, p_what text, p_started timestamptz default now())
returns uuid language plpgsql security definer set search_path = '' as $$
begin
  if not horsegpt.flag_on('insurance_clock') then raise exception 'HG_OFF: the claim clock is switched off' using errcode = '22023'; end if;
  if not horsegpt.cover_mine(p_policy) then raise exception 'HG_NOT_FOUND: that policy is gone' using errcode = '22023'; end if;
  if char_length(btrim(coalesce(p_what, ''))) not between 1 and 200 then raise exception 'HG_NEEDS_WORDS: say what happened' using errcode = '22023'; end if;
  if p_started is null or p_started > now() + interval '5 minutes' or p_started < now() - interval '60 days' then raise exception 'HG_BAD_TIME: pick a time in the last 60 days' using errcode = '22023'; end if;
  if (select count(*) from horsegpt.stablecover_clocks c where c.policy_id = p_policy and c.told_at is null and c.closed_at is null) >= 5 then raise exception 'HG_TOO_MANY: finish the clocks already running on this policy' using errcode = '22023'; end if;
  return horsegpt.cover_clock_put(p_policy, p_what, least(p_started, now()), null);
end $$;

-- "I told them": stops the clock and writes the claim down once. Returns the claim.
create or replace function horsegpt.cover_clock_told(p_id uuid, p_how text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare c horsegpt.stablecover_clocks%rowtype; v_claim uuid;
begin
  select * into c from horsegpt.stablecover_clocks where id = p_id for update;
  if not found or not horsegpt.cover_mine(c.policy_id) then raise exception 'HG_NOT_FOUND: that clock is gone' using errcode = '22023'; end if;
  if c.closed_at is not null then raise exception 'HG_DONE: that clock was already stopped' using errcode = '22023'; end if;
  if c.told_at is not null then return c.claim_id; end if;
  insert into horsegpt.money_claims (policy_id, created_by, happened_on, what) values (c.policy_id, (select auth.uid()), c.started_at::date, c.what) returning id into v_claim;
  update horsegpt.stablecover_clocks set told_at = now(), told_how = p_how, claim_id = v_claim where id = p_id;
  return v_claim;
end $$;

create or replace function horsegpt.cover_clock_close(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update horsegpt.stablecover_clocks c set closed_at = now() where c.id = p_id and c.told_at is null and c.closed_at is null and horsegpt.cover_mine(c.policy_id);
  if not found then raise exception 'HG_NOT_FOUND: that clock is gone or already stopped' using errcode = '22023'; end if;
end $$;

-- One notice to the agent whose page is on the policy, only when the member taps. It does not stop the clock: the insurer still has to hear.
-- The horse is named only when the policy's keeper owns it. The messages rule for young members holds here too.
create or replace function horsegpt.cover_agent_tell(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); c horsegpt.stablecover_clocks%rowtype; v_agent uuid; v_horse text; v_sent uuid; v_max integer := horsegpt.setting_int('insurance_agent_tells_per_day');
begin
  select * into c from horsegpt.stablecover_clocks where id = p_id for update;
  if not found or not horsegpt.cover_mine(c.policy_id) or c.closed_at is not null then raise exception 'HG_NOT_FOUND: that clock is gone or already stopped' using errcode = '22023'; end if;
  if c.agent_told_at is not null then raise exception 'HG_DONE: your agent already has this' using errcode = '22023'; end if;
  select a.owner_id into v_agent from horsegpt.stablecover_policies s join horsegpt.profiles a on a.id = s.agent_page_id where s.id = c.policy_id and a.claim_status in ('claimed', 'verified') and not horsegpt.blocked_either(a.owner_id);
  if v_agent is null or v_agent = v_me or horsegpt.youth_message_rule(v_me, v_agent) <> 'ok' then raise exception 'HG_NO_AGENT: this policy has no agent on HorseGPT. Call them' using errcode = '22023'; end if;
  select a.name into v_horse from horsegpt.stablecover_policies s join horsegpt.animals a on a.id = s.horse_uuid where s.id = c.policy_id and horsegpt.cover_owns(horsegpt.money_keeper(s.owner_id, s.barn_id), a.id);
  -- Counted apart from the clocks, so removing a policy doesn't start the count again.
  if not horsegpt_lockbox.rate_ok('cover_agent_tell', v_me::text, v_max, interval '1 day') then raise exception 'HG_RATE_LIMIT: you told agents as often as you can in a day. Call them' using errcode = '54000'; end if;
  v_sent := horsegpt.notify(v_agent, 'comments', 'insurance_agent_tell', left(horsegpt.display_name(v_me) || ' may have a claim' || coalesce(' on ' || v_horse, ''), 200),
    'What happened: ' || c.what || '. Please get in touch with them.', null, v_me, 'stablecover_clock', c.id);
  if v_sent is null then raise exception 'HG_NOT_SENT: your agent has these notices off. Call them' using errcode = '22023'; end if;
  update horsegpt.stablecover_clocks set agent_told_at = now() where id = p_id;
end $$;

-- Fills a claim packet with the member's own picks: [{"kind":"care"|"cost"|"paper","ref":uuid}]. The words come from the records themselves, never from the form. Replaces what was in it.
create or replace function horsegpt.cover_packet_set(p_claim uuid, p_items jsonb, p_note text)
returns integer language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); v_horse uuid; v_max integer := horsegpt.setting_int('insurance_packet_items_max'); v_n integer; v_got integer;
begin
  select s.horse_uuid into v_horse from horsegpt.money_claims c join horsegpt.stablecover_policies s on s.id = c.policy_id where c.id = p_claim and horsegpt.money_can(s.owner_id, s.barn_id, true) for update of c;
  if not found then raise exception 'HG_NOT_FOUND: that claim is gone' using errcode = '22023'; end if;
  if jsonb_typeof(p_items) is distinct from 'array' then raise exception 'HG_BAD_LIST: pick what goes in' using errcode = '22023'; end if;
  if jsonb_array_length(p_items) > v_max then raise exception 'HG_TOO_MANY: % things at most', v_max using errcode = '22023'; end if;
  delete from horsegpt.stablecover_packet_items where claim_id = p_claim;
  with picks as (select distinct on (x ->> 'kind', x ->> 'ref') x ->> 'kind' kind, (x ->> 'ref')::uuid ref from jsonb_array_elements(p_items) x),
  found as (
    select 'care' kind, r.id ref, r.occurred_on happened_on, left(coalesce(nullif(btrim(r.title), ''), initcap(replace(r.kind, '_', ' '))), 300) title,
           left((select string_agg(initcap(replace(regexp_replace(d.key, '([a-z])([A-Z])', '\1 \2', 'g'), '_', ' ')) || ': ' || (d.value #>> '{}'), chr(10) order by d.key) from jsonb_each(r.details) d where jsonb_typeof(d.value) in ('string', 'number') and btrim(d.value #>> '{}') <> ''), 4000) words, null::bigint amount, r.animal_id horse
      from horsegpt.care_records r join picks p on p.kind = 'care' and p.ref = r.id where r.animal_id = v_horse and (r.created_by = v_me or horsegpt._horse_can(v_me, r.animal_id, r.area_code, false))
    union all
    select 'cost', e.id, e.spent_on, left(coalesce(nullif(btrim(e.vendor), ''), initcap(replace(e.kind, '_', ' '))), 300), left(e.notes, 4000), e.amount_cents, null
      from horsegpt.expenses e join picks p on p.kind = 'cost' and p.ref = e.id where horsegpt.money_can(e.created_by, e.barn_id, true)
    union all
    select 'paper', u.id, u.report_date, left(coalesce(nullif(btrim(u.title), ''), u.file_name, 'Paper'), 300), null, null, null
      from horsegpt.uploads u join picks p on p.kind = 'paper' and p.ref = u.id where u.owner_id = v_me and u.status <> 'undone')
  insert into horsegpt.stablecover_packet_items (claim_id, created_by, kind, ref_id, from_horse, happened_on, title, words, amount_cents, position)
  select p_claim, v_me, f.kind, f.ref, f.horse, f.happened_on, f.title, f.words, f.amount, row_number() over (order by f.kind, f.happened_on nulls last, f.title) from found f;
  get diagnostics v_got = row_count;
  select count(distinct (x ->> 'kind') || (x ->> 'ref')) into v_n from jsonb_array_elements(p_items) x;
  if v_got <> v_n then raise exception 'HG_NOT_YOURS: one of those records is gone or not yours to share. Open the page again' using errcode = '42501'; end if;
  update horsegpt.money_claims set packet_note = nullif(btrim(left(p_note, 2000)), '') where id = p_claim;
  return v_got;
end $$;

create or replace function horsegpt.cover_link_make(p_claim uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); v_code text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
begin
  if not horsegpt.flag_on('insurance_packet_links') then raise exception 'HG_OFF: private packet links are switched off' using errcode = '22023'; end if;
  if not horsegpt.cover_claim_mine(p_claim) then raise exception 'HG_NOT_FOUND: that claim is gone' using errcode = '22023'; end if;
  if horsegpt.is_minor_account(v_me) then raise exception 'HG_ADULTS: ask a parent to send it, or print it' using errcode = '42501'; end if;
  if not exists (select 1 from horsegpt.stablecover_packet_items i where i.claim_id = p_claim) then raise exception 'HG_EMPTY: put something in the packet first' using errcode = '22023'; end if;
  if exists (select 1 from horsegpt.stablecover_packet_items i where i.claim_id = p_claim and i.kind = 'care' and not horsegpt.cover_care_sendable(v_me, i.ref_id, i.from_horse)) then
    raise exception 'HG_NOT_YOURS: only the horse''s owner can put its care records on a link. Take them out of the packet, or print it' using errcode = '42501'; end if;
  delete from horsegpt.stablecover_packet_links where claim_id = p_claim;
  insert into horsegpt.stablecover_packet_links (claim_id, created_by, code_hash, sent_by, ends_at)
  values (p_claim, v_me, encode(sha256(convert_to(v_code, 'UTF8')), 'hex'), coalesce(horsegpt.display_name(v_me), 'A HorseGPT member'), now() + make_interval(days => horsegpt.setting_int('insurance_packet_link_days')));
  return v_code;
end $$;

create or replace function horsegpt.cover_link_stop(p_claim uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not horsegpt.cover_claim_mine(p_claim) then raise exception 'HG_NOT_FOUND: that claim is gone' using errcode = '22023'; end if;
  delete from horsegpt.stablecover_packet_links where claim_id = p_claim;
end $$;

-- What a private link opens. Only the site's own server may ask. Checked again at every opening: the person who made it still keeps the policy (for a barn's, still handles its money),
-- care records and the horse's name come along only while that person owns the horse, and a paper only while it is theirs.
create or replace function horsegpt.cover_by_link(p_code text, p_visitor text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare k horsegpt.stablecover_packet_links%rowtype; v jsonb;
begin
  if not horsegpt.flag_on('insurance_packet_links') or not horsegpt.flag_on('app_insurance') then return null; end if;
  if not horsegpt_lockbox.rate_ok('cover_by_link:visitor', coalesce(p_visitor, ''), 30, interval '10 minutes') then raise exception 'HG_RATE_LIMIT: too many tries. Wait ten minutes' using errcode = '54000'; end if;
  select * into k from horsegpt.stablecover_packet_links where code_hash = encode(sha256(convert_to(coalesce(p_code, ''), 'UTF8')), 'hex') and ends_at > now();
  if not found or not horsegpt.account_active(k.created_by) then return null; end if;
  select jsonb_build_object('from', k.sent_by, 'ends_at', k.ends_at, 'company', s.company, 'policy_no', s.policy_no, 'kind', coalesce(horsegpt.cover_word('insurance_kinds', coalesce(s.kind_key, s.kind)), 'Policy'),
      'horse', (select a.name from horsegpt.animals a where a.id = s.horse_uuid and horsegpt.cover_owns(k.created_by, a.id)), 'happened_on', c.happened_on, 'what', c.what, 'claim_no', c.claim_no, 'asked_cents', c.asked_cents, 'note', c.packet_note,
      'items', coalesce((select jsonb_agg(jsonb_build_object('kind', i.kind, 'on', i.happened_on, 'title', i.title, 'words', i.words, 'amount_cents', i.amount_cents,
         'path', (select u.file_path from horsegpt.uploads u where i.kind = 'paper' and u.id = i.ref_id and u.owner_id = k.created_by and u.status <> 'undone')) order by i.position) from horsegpt.stablecover_packet_items i where i.claim_id = c.id and (i.kind <> 'care' or horsegpt.cover_care_sendable(k.created_by, i.ref_id, i.from_horse))), '[]'::jsonb))
    into v from horsegpt.money_claims c join horsegpt.stablecover_policies s on s.id = c.policy_id
   where c.id = k.claim_id and case when s.barn_id is null then s.owner_id = k.created_by else horsegpt._barn_access(k.created_by, s.barn_id, 'money') end;
  if v is null then return null; end if;
  update horsegpt.stablecover_packet_links set opened_at = coalesce(opened_at, now()) where id = k.id;
  return v;
end $$;

-- When somebody who typed into a barn's insurance deletes their account, the cover lines, clocks and packet items go to the barn's owner, as Money does for the policy and the claim.
create or replace function horsegpt.cover_barn_handover()
returns trigger language plpgsql security definer set search_path = '' as $$
declare e record; v_ev uuid;
begin
  -- A calendar item can't change hands, so the owner gets their own copy with its reminders. The old one goes with the account.
  for e in select x as was, p.owner_id as heir from horsegpt.calendar_events x join horsegpt.stablecover_clocks c on c.id = x.source_id join horsegpt.stablecover_policies s on s.id = c.policy_id
             join horsegpt.profiles p on p.id = s.barn_id join auth.users u on u.id = p.owner_id
            where x.source_table = 'stablecover_clocks' and x.status = 'open' and x.created_by = old.id and p.owner_id <> old.id loop
    insert into horsegpt.calendar_events (created_by, area_code, kind, title, starts_at, all_day, visibility, source_table, source_id)
    values (e.heir, (e.was).area_code, (e.was).kind, (e.was).title, (e.was).starts_at, false, 'private', 'stablecover_clocks', (e.was).source_id) returning id into v_ev;
    insert into horsegpt.event_reminders (event_id, user_id, minutes_before, channel) select v_ev, e.heir, r.minutes_before, r.channel from horsegpt.event_reminders r where r.event_id = (e.was).id and r.user_id = old.id on conflict do nothing;
  end loop;
  update horsegpt.stablecover_covers x set created_by = p.owner_id from horsegpt.stablecover_policies s join horsegpt.profiles p on p.id = s.barn_id join auth.users u on u.id = p.owner_id
   where s.id = x.policy_id and x.created_by = old.id and p.owner_id <> old.id;
  update horsegpt.stablecover_clocks x set created_by = p.owner_id from horsegpt.stablecover_policies s join horsegpt.profiles p on p.id = s.barn_id join auth.users u on u.id = p.owner_id
   where s.id = x.policy_id and x.created_by = old.id and p.owner_id <> old.id;
  update horsegpt.stablecover_packet_items x set created_by = p.owner_id from horsegpt.money_claims m join horsegpt.stablecover_policies s on s.id = m.policy_id join horsegpt.profiles p on p.id = s.barn_id join auth.users u on u.id = p.owner_id
   where m.id = x.claim_id and x.created_by = old.id and p.owner_id <> old.id;
  return old;
end $$;
create trigger horsegpt_insurance_handover before delete on auth.users for each row execute function horsegpt.cover_barn_handover();

revoke all on function horsegpt.cover_care_open(uuid, uuid, uuid), horsegpt.cover_care_sendable(uuid, uuid, uuid), horsegpt.cover_item_mine(uuid, text, uuid, uuid), horsegpt.cover_barn_handover(), horsegpt.cover_claim_mine(uuid), horsegpt.cover_clock_put(uuid, text, timestamptz, uuid), horsegpt.cover_from_care(), horsegpt.cover_clock_calendar(), horsegpt.cover_clock_start(uuid, text, timestamptz), horsegpt.cover_clock_told(uuid, text), horsegpt.cover_clock_close(uuid), horsegpt.cover_agent_tell(uuid), horsegpt.cover_packet_set(uuid, jsonb, text), horsegpt.cover_link_make(uuid), horsegpt.cover_link_stop(uuid), horsegpt.cover_by_link(text, text) from public, anon, authenticated;
grant execute on function horsegpt.cover_item_mine(uuid, text, uuid, uuid), horsegpt.cover_claim_mine(uuid), horsegpt.cover_clock_start(uuid, text, timestamptz), horsegpt.cover_clock_told(uuid, text), horsegpt.cover_clock_close(uuid), horsegpt.cover_agent_tell(uuid), horsegpt.cover_packet_set(uuid, jsonb, text), horsegpt.cover_link_make(uuid), horsegpt.cover_link_stop(uuid) to authenticated, service_role;
grant execute on function horsegpt.cover_by_link(text, text) to service_role;

insert into core.node_sources (home_table, id_column, key_columns, entity_type, kind, kind_column, label_column, owner_column, owner_relation, private_links, on_demand, description) values
  ('stablecover_clocks', 'id', '{id}', 'contract_legal_waiver', 'stablecover_clock', null, null, 'created_by', 'belongs_to', true, true, 'A clock to tell an insurer, made a node when first looked up'),
  ('stablecover_packet_items', 'id', '{id}', 'contract_legal_waiver', 'stablecover_packet_item', null, null, 'created_by', 'belongs_to', true, true, 'A record in a claim packet, made a node when first looked up'),
  ('stablecover_packet_links', 'id', '{id}', 'contract_legal_waiver', 'stablecover_packet_link', null, null, 'created_by', 'belongs_to', true, true, 'A private link to a claim packet, made a node when first looked up')
on conflict (home_table) do nothing;
