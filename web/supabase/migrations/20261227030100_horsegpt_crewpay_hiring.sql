-- CrewPay hiring: the people who asked about a job, the stage each is at, their references and the offers made to them. Additive.
-- Undo: supabase/undo/UNDO_20261227030100_horsegpt_crewpay_hiring.sql

-- Who may hire: the member for their own place, or a barn's owner and managers.
create function horsegpt.crew_hire_can(p_owner uuid, p_barn uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select horsegpt.is_member() and case when p_barn is null then p_owner = (select auth.uid()) else horsegpt.barn_can(p_barn, 'manage') end;
$$;
-- The top number of rows one member adds to one list in a day, from Admin. Each list is written out, because the live tool refuses SQL built at run time. The last five come in the next file.
create function horsegpt.crew_row_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_max int := horsegpt.setting_int('crewpay_rows_per_day'); n int;
begin
  if (select auth.uid()) is null then return new; end if;
  if tg_table_name = 'crew_applicants' then select count(*) into n from horsegpt.crew_applicants x where x.created_by = new.created_by and x.created_at > now() - interval '1 day';
  elsif tg_table_name = 'crew_references' then select count(*) into n from horsegpt.crew_references x where x.created_by = new.created_by and x.created_at > now() - interval '1 day';
  elsif tg_table_name = 'crew_offers' then select count(*) into n from horsegpt.crew_offers x where x.created_by = new.created_by and x.created_at > now() - interval '1 day';
  elsif tg_table_name = 'crew_paper_marks' then select count(*) into n from horsegpt.crew_paper_marks x where x.created_by = new.created_by and x.created_at > now() - interval '1 day';
  elsif tg_table_name = 'crew_housing' then select count(*) into n from horsegpt.crew_housing x where x.created_by = new.created_by and x.created_at > now() - interval '1 day';
  elsif tg_table_name = 'crew_stays' then select count(*) into n from horsegpt.crew_stays x where x.created_by = new.created_by and x.created_at > now() - interval '1 day';
  elsif tg_table_name = 'crew_agreements' then select count(*) into n from horsegpt.crew_agreements x where x.created_by = new.created_by and x.created_at > now() - interval '1 day';
  elsif tg_table_name = 'crew_credits' then select count(*) into n from horsegpt.crew_credits x where x.created_by = new.created_by and x.created_at > now() - interval '1 day';
  else raise exception 'HG_NO_LIMIT: % has no daily limit written', tg_table_name using errcode = '22023';
  end if;
  if n >= v_max then raise exception 'HG_RATE_LIMIT: % rows a day', v_max using errcode = '22023'; end if;
  return new;
end $$;

create table horsegpt.crew_applicants (
  id uuid primary key default gen_random_uuid(),
  created_by uuid not null default auth.uid() references auth.users (id) on delete cascade,
  barn_id uuid references horsegpt.profiles (id) on delete cascade,
  job_id uuid references horsegpt.job_posts (id) on delete set null,
  user_id uuid references auth.users (id) on delete set null,
  name text not null check (char_length(btrim(name)) between 1 and 120),
  phone text check (char_length(phone) <= 40),
  email text check (char_length(email) <= 200),
  for_job text check (char_length(for_job) <= 120),
  stage text not null default 'new' check (stage in ('new', 'talking', 'interview', 'references', 'offer', 'hired', 'no')),
  meet_at timestamptz,
  meet_where text check (char_length(meet_where) <= 200),
  notes text check (char_length(notes) <= 2000),
  crew_id uuid references horsegpt.money_crew (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index crew_applicants_job_person on horsegpt.crew_applicants (job_id, user_id) where job_id is not null and user_id is not null;
create index crew_applicants_by_idx on horsegpt.crew_applicants (created_by, stage);
create index crew_applicants_barn_idx on horsegpt.crew_applicants (barn_id, stage) where barn_id is not null;
create index crew_applicants_user_idx on horsegpt.crew_applicants (user_id) where user_id is not null;
create index crew_applicants_crew_idx on horsegpt.crew_applicants (crew_id) where crew_id is not null;
comment on table horsegpt.crew_applicants is 'People who asked about a job, and how far along each is. The person never sees the notes.';

create table horsegpt.crew_references (
  id uuid primary key default gen_random_uuid(),
  applicant_id uuid not null references horsegpt.crew_applicants (id) on delete cascade,
  created_by uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 120),
  relation text check (char_length(relation) <= 120),
  phone text check (char_length(phone) <= 40),
  called_on date,
  said text check (char_length(said) <= 1000),
  hire_again text check (hire_again in ('yes', 'no', 'unsure')),
  created_at timestamptz not null default now()
);
create index crew_references_applicant_idx on horsegpt.crew_references (applicant_id);
create index crew_references_by_idx on horsegpt.crew_references (created_by);
comment on table horsegpt.crew_references is 'People called about somebody who asked for a job, and what they said. Only the ones who hire see it.';

create table horsegpt.crew_offers (
  id uuid primary key default gen_random_uuid(),
  applicant_id uuid not null references horsegpt.crew_applicants (id) on delete cascade,
  created_by uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 120),
  worker_type text not null default 'employee' check (worker_type in ('employee', 'contractor')),
  pay_by text not null default 'hour' check (pay_by in ('hour', 'day', 'job', 'month')),
  rate_cents bigint not null check (rate_cents between 0 and 100000000),
  hours_week numeric(5,2) check (hours_week between 0 and 168),
  starts_on date,
  housing boolean not null default false,
  terms text check (char_length(terms) <= 4000),
  status text not null default 'draft' check (status in ('draft', 'sent', 'yes', 'no', 'taken_back')),
  sent_at timestamptz,
  answered_at timestamptz,
  answered_here boolean,
  answer_note text check (char_length(answer_note) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index crew_offers_one_open on horsegpt.crew_offers (applicant_id) where status in ('draft', 'sent', 'yes');
create index crew_offers_applicant_idx on horsegpt.crew_offers (applicant_id);
create index crew_offers_by_idx on horsegpt.crew_offers (created_by);
comment on table horsegpt.crew_offers is 'A job offered to one person, with the pay, and their answer. Once sent its words never change.';

create table horsegpt.crew_told (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  barn_id uuid references horsegpt.profiles (id) on delete set null,
  kind text not null check (kind in ('offer', 'agreement', 'pay', 'hours')),
  ref_id uuid not null,
  words text check (char_length(words) <= 6000),
  was_in timestamptz,
  was_out timestamptz,
  now_in timestamptz,
  now_out timestamptz,
  created_at timestamptz not null default clock_timestamp(),
  check (case when kind = 'hours' then was_in is not null and now_in is not null and now_out is not null and words is null else words is not null and was_in is null end)
);
create index crew_told_user_idx on horsegpt.crew_told (user_id, created_at desc);
create index crew_told_ref_idx on horsegpt.crew_told (ref_id, created_at);
create index crew_told_by_idx on horsegpt.crew_told (created_by) where created_by is not null;
create index crew_told_barn_idx on horsegpt.crew_told (barn_id) where barn_id is not null;
comment on table horsegpt.crew_told is 'A copy that stays: clock times before and after a fix, and the typed words an under-18 worker was sent, so a linked parent reads the same ones.';

alter table horsegpt.crew_applicants enable row level security;
alter table horsegpt.crew_applicants force row level security;
alter table horsegpt.crew_references enable row level security;
alter table horsegpt.crew_references force row level security;
alter table horsegpt.crew_offers enable row level security;
alter table horsegpt.crew_offers force row level security;
alter table horsegpt.crew_told enable row level security;
alter table horsegpt.crew_told force row level security;
create policy crew_applicants_read on horsegpt.crew_applicants for select to authenticated using (horsegpt.crew_hire_can(created_by, barn_id));
create policy crew_applicants_add on horsegpt.crew_applicants for insert to authenticated with check (created_by = (select auth.uid()) and horsegpt.crew_hire_can(created_by, barn_id));
create policy crew_applicants_change on horsegpt.crew_applicants for update to authenticated using (horsegpt.crew_hire_can(created_by, barn_id)) with check (horsegpt.crew_hire_can(created_by, barn_id));
create policy crew_applicants_drop on horsegpt.crew_applicants for delete to authenticated using (horsegpt.crew_hire_can(created_by, barn_id));
create policy crew_references_read on horsegpt.crew_references for select to authenticated using (exists (select 1 from horsegpt.crew_applicants a where a.id = applicant_id));
create policy crew_references_add on horsegpt.crew_references for insert to authenticated with check (created_by = (select auth.uid()) and exists (select 1 from horsegpt.crew_applicants a where a.id = applicant_id));
create policy crew_references_change on horsegpt.crew_references for update to authenticated using (exists (select 1 from horsegpt.crew_applicants a where a.id = applicant_id)) with check (exists (select 1 from horsegpt.crew_applicants a where a.id = applicant_id));
create policy crew_references_drop on horsegpt.crew_references for delete to authenticated using (exists (select 1 from horsegpt.crew_applicants a where a.id = applicant_id));
create policy crew_offers_read on horsegpt.crew_offers for select to authenticated using (exists (select 1 from horsegpt.crew_applicants a where a.id = applicant_id));
create policy crew_offers_add on horsegpt.crew_offers for insert to authenticated with check (created_by = (select auth.uid()) and exists (select 1 from horsegpt.crew_applicants a where a.id = applicant_id));
create policy crew_offers_change on horsegpt.crew_offers for update to authenticated using (status = 'draft' and exists (select 1 from horsegpt.crew_applicants a where a.id = applicant_id)) with check (status = 'draft');
create policy crew_offers_drop on horsegpt.crew_offers for delete to authenticated using (status = 'draft' and exists (select 1 from horsegpt.crew_applicants a where a.id = applicant_id));
-- Only the doors below write it. Offers show to the ones who hire, the rest to the ones who handle the pay.
create policy crew_told_read on horsegpt.crew_told for select to authenticated using (case when kind = 'offer' then horsegpt.crew_hire_can(created_by, barn_id) else horsegpt.money_can(created_by, barn_id, true) end);
revoke all on horsegpt.crew_applicants, horsegpt.crew_references, horsegpt.crew_offers, horsegpt.crew_told from public, anon, authenticated;
grant select on horsegpt.crew_told to authenticated;
grant select, delete on horsegpt.crew_applicants, horsegpt.crew_references, horsegpt.crew_offers to authenticated;
grant insert (created_by, barn_id, name, phone, email, for_job, notes), update (name, phone, email, for_job, notes, meet_at, meet_where) on horsegpt.crew_applicants to authenticated;
grant insert (created_by, applicant_id, name, relation, phone, called_on, said, hire_again), update (name, relation, phone, called_on, said, hire_again) on horsegpt.crew_references to authenticated;
grant insert (created_by, applicant_id, title, worker_type, pay_by, rate_cents, hours_week, starts_on, housing, terms), update (title, worker_type, pay_by, rate_cents, hours_week, starts_on, housing, terms) on horsegpt.crew_offers to authenticated;
grant select, insert, update, delete on horsegpt.crew_applicants, horsegpt.crew_references, horsegpt.crew_offers, horsegpt.crew_told to service_role;
create trigger crew_applicants_touch before update on horsegpt.crew_applicants for each row execute function horsegpt.touch_updated_at();
create trigger crew_offers_touch before update on horsegpt.crew_offers for each row execute function horsegpt.touch_updated_at();
create trigger crew_applicants_guard before insert on horsegpt.crew_applicants for each row execute function horsegpt.crew_row_guard();
create trigger crew_references_guard before insert on horsegpt.crew_references for each row execute function horsegpt.crew_row_guard();
create trigger crew_offers_guard before insert on horsegpt.crew_offers for each row execute function horsegpt.crew_row_guard();

-- Whether typed words of this place may show to a member: anybody 18 or over, or a teen with a linked parent. Under 13 only when their own parent typed them.
create function horsegpt.crew_words_ok(p_user uuid, p_from uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select p_user is null or not horsegpt.is_minor_account(p_user) or (p_from is not null and horsegpt.is_linked_parent(p_from, p_user)) or (horsegpt.is_linked_parent(null, p_user) and not horsegpt.is_under_13_account(p_user));
$$;
-- Whether the member signed in may send typed words to a worker: the same rule as a message, and no block with them or with the one who keeps the place's pay.
create function horsegpt.crew_may_send(p_to uuid, p_keeper uuid)
returns text language sql stable security definer set search_path = '' as $$
  select case when p_to is null or p_to = (select auth.uid()) then 'ok'
    when horsegpt.blocked_either(p_to) or exists (select 1 from horsegpt.blocks b where (b.blocker = p_to and b.blocked = p_keeper) or (b.blocker = p_keeper and b.blocked = p_to)) then 'blocked'
    else horsegpt.youth_message_rule((select auth.uid()), p_to) end;
$$;
-- Keeps a copy of the words an under-18 worker was sent.
create function horsegpt.crew_tell(p_user uuid, p_barn uuid, p_kind text, p_ref uuid, p_words text)
returns void language sql security definer set search_path = '' as $$
  insert into horsegpt.crew_told (user_id, barn_id, kind, ref_id, words) select p_user, p_barn, p_kind, p_ref, p_words where p_user is not null and horsegpt.is_minor_account(p_user);
$$;
-- Everything an offer says, as one text.
create function horsegpt.crew_offer_words(o horsegpt.crew_offers)
returns text language sql stable set search_path = '' as $$
  select o.title || '. ' || horsegpt.cash_dollars(o.rate_cents) || ' by the ' || o.pay_by || coalesce('. ' || trim_scale(o.hours_week) || ' hours a week', '') || coalesce('. Starts ' || o.starts_on, '') || case when o.housing then '. Housing comes with it' else '' end || coalesce('. ' || o.terms, '');
$$;

-- The interview shows in Today and on the calendar of the member who set it. It moves with the time and goes when the person is hired, turned down or removed.
create function horsegpt.crew_meet_calendar()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_by uuid;
begin
  if tg_op <> 'INSERT' then
    -- When another manager moves it, it stays on the calendar of the member who set it.
    select e.created_by into v_by from horsegpt.calendar_events e where e.source_table = 'crew_applicants' and e.source_id = old.id and e.status = 'open' order by e.created_at limit 1;
    delete from horsegpt.calendar_events e where e.source_table = 'crew_applicants' and e.source_id = old.id and e.status = 'open';
  end if;
  if tg_op = 'DELETE' then return old; end if;
  if new.meet_at is null or new.meet_at < now() or new.stage in ('hired', 'no') then return new; end if;
  insert into horsegpt.calendar_events (created_by, area_code, kind, title, starts_at, all_day, visibility, source_table, source_id)
  values (coalesce(v_by, (select auth.uid()), new.created_by), 'barn', 'crew_interview', left('Interview: ' || new.name, 200), new.meet_at, false, 'private', 'crew_applicants', new.id);
  return new;
end $$;
create trigger crew_applicants_calendar after insert or update of meet_at, stage, name or delete on horsegpt.crew_applicants for each row execute function horsegpt.crew_meet_calendar();

-- Moves somebody to another stage. Hired is only set by crew_hire.
create function horsegpt.crew_stage(p_id uuid, p_stage text)
returns void language plpgsql security definer set search_path = '' as $$
declare a horsegpt.crew_applicants%rowtype;
begin
  select * into a from horsegpt.crew_applicants where id = p_id for update;
  if a.id is null or not horsegpt.crew_hire_can(a.created_by, a.barn_id) then raise exception 'HG_NOT_FOUND: that person is gone' using errcode = '22023'; end if;
  if p_stage not in ('new', 'talking', 'interview', 'references', 'offer', 'no') then raise exception 'HG_BAD_VALUE: that is not a stage' using errcode = '22023'; end if;
  if a.stage = 'hired' and a.crew_id is not null then raise exception 'HG_HIRED: they are already on your crew' using errcode = '22023'; end if;
  if p_stage = 'no' and exists (select 1 from horsegpt.crew_offers o where o.applicant_id = a.id and o.status in ('sent', 'yes')) then
    raise exception 'HG_OPEN_OFFER: take back the offer first' using errcode = '22023';
  end if;
  update horsegpt.crew_applicants set stage = p_stage where id = p_id;
end $$;

-- Brings in the members who answered one of your own job posts, each once.
create function horsegpt.crew_from_job(p_job uuid, p_barn uuid)
returns integer language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); j horsegpt.job_posts%rowtype; n int;
begin
  if not horsegpt.flag_on('app_crewpay') then raise exception 'HG_OFF: CrewPay is switched off' using errcode = '22023'; end if;
  select * into j from horsegpt.job_posts where id = p_job and poster_id = v_me;
  if j.id is null or not horsegpt.crew_hire_can(v_me, p_barn) then raise exception 'HG_NOT_FOUND: that job post is not yours' using errcode = '22023'; end if;
  insert into horsegpt.crew_applicants (created_by, barn_id, job_id, user_id, name, for_job)
  select v_me, p_barn, j.id, c.user_id, left(horsegpt.display_name(c.user_id), 120), j.title from horsegpt.job_contacts c
   where c.job_id = j.id and horsegpt.account_active(c.user_id) and not horsegpt.blocked_either(c.user_id) and horsegpt.display_name(c.user_id) is not null
  on conflict do nothing;
  get diagnostics n = row_count;
  return n;
end $$;

-- What the ones who hire do with an offer: send it, take it back, or write down the answer of somebody without an account.
create function horsegpt.crew_offer_mark(p_id uuid, p_to text)
returns void language plpgsql security definer set search_path = '' as $$
declare o horsegpt.crew_offers%rowtype; a horsegpt.crew_applicants%rowtype; v_may text;
begin
  if not horsegpt.flag_on('app_crewpay') then raise exception 'HG_OFF: CrewPay is switched off' using errcode = '22023'; end if;
  select * into o from horsegpt.crew_offers where id = p_id for update;
  select * into a from horsegpt.crew_applicants where id = o.applicant_id for update;
  if a.id is null or not horsegpt.crew_hire_can(a.created_by, a.barn_id) then raise exception 'HG_NOT_FOUND: that offer is gone' using errcode = '22023'; end if;
  if p_to = 'sent' and o.status = 'draft' then
    v_may := horsegpt.crew_may_send(a.user_id, horsegpt.money_keeper(a.created_by, a.barn_id));
    if 'blocked' in (v_may, horsegpt.crew_may_send(a.user_id, a.created_by)) then raise exception 'HG_BLOCKED: you can''t send them an offer here' using errcode = '22023'; end if;
    if v_may <> 'ok' then raise exception 'HG_DM_NOT_ALLOWED: youth_rule' using errcode = '42501'; end if;
    update horsegpt.crew_offers set status = 'sent', sent_at = now() where id = o.id;
    update horsegpt.crew_applicants set stage = 'offer' where id = a.id;
    perform horsegpt.crew_tell(a.user_id, a.barn_id, 'offer', o.id, horsegpt.crew_offer_words(o));
    perform horsegpt.notify(a.user_id, 'comments', 'crew_offer', 'You have a job offer: ' || o.title, 'Read it, then answer yes or no', '/crew/mine', (select auth.uid()), 'crew_offer', o.id);
  elsif p_to = 'taken_back' and o.status in ('sent', 'yes') and a.crew_id is null then
    update horsegpt.crew_offers set status = 'taken_back' where id = o.id;
    perform horsegpt.notify(a.user_id, 'comments', 'crew_offer_back', 'A job offer was taken back' || case when horsegpt.crew_words_ok(a.user_id, o.created_by) then ': ' || o.title else '' end, null, '/crew/mine', (select auth.uid()), 'crew_offer', o.id);
  elsif p_to in ('yes', 'no') and o.status = 'sent' and a.user_id is null then
    update horsegpt.crew_offers set status = p_to, answered_at = now(), answered_here = false where id = o.id;
  elsif a.user_id is not null and p_to in ('yes', 'no') then
    raise exception 'HG_THEIR_ANSWER: only they can answer this offer' using errcode = '42501';
  else raise exception 'HG_STALE: that offer already changed. Reload the page' using errcode = '22023'; end if;
end $$;

-- The person who got the offer says yes or no.
create function horsegpt.crew_offer_answer(p_id uuid, p_yes boolean, p_note text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); o horsegpt.crew_offers%rowtype; a horsegpt.crew_applicants%rowtype;
begin
  select * into o from horsegpt.crew_offers where id = p_id for update;
  select * into a from horsegpt.crew_applicants where id = o.applicant_id;
  if a.id is null or a.user_id is distinct from v_me or v_me is null or not horsegpt.is_member() or o.status = 'draft' then raise exception 'HG_NOT_FOUND: that offer is gone' using errcode = '22023'; end if;
  if o.status <> 'sent' then raise exception 'HG_STALE: that offer already changed. Reload the page' using errcode = '22023'; end if;
  update horsegpt.crew_offers set status = case when p_yes then 'yes' else 'no' end, answered_at = now(), answered_here = true, answer_note = nullif(left(btrim(p_note), 500), '') where id = p_id;
  perform horsegpt.notify(case when a.barn_id is null or horsegpt._barn_access(o.created_by, a.barn_id, 'manage') then o.created_by else (select p.owner_id from horsegpt.profiles p where p.id = a.barn_id) end,
    'comments', 'crew_offer_answer', a.name || case when p_yes then ' said yes to your job offer' else ' said no to your job offer' end, null, '/crew/hiring/' || a.id, v_me, 'crew_offer', o.id);
end $$;

-- Puts somebody who said yes on the crew list, with the pay they agreed to. They said yes to this place, so they may see their own hours and pay here.
create function horsegpt.crew_hire(p_id uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); a horsegpt.crew_applicants%rowtype; o horsegpt.crew_offers%rowtype; v_crew uuid;
begin
  if not horsegpt.flag_on('app_crewpay') then raise exception 'HG_OFF: CrewPay is switched off' using errcode = '22023'; end if;
  select * into a from horsegpt.crew_applicants where id = p_id for update;
  if a.id is null or not horsegpt.crew_hire_can(a.created_by, a.barn_id) then raise exception 'HG_NOT_FOUND: that person is gone' using errcode = '22023'; end if;
  if not horsegpt.money_can(v_me, a.barn_id, true) then raise exception 'HG_NO_MONEY: only the ones who handle this barn''s money can add to the crew. Ask the owner' using errcode = '42501'; end if;
  if a.crew_id is not null then raise exception 'HG_HIRED: they are already on your crew' using errcode = '22023'; end if;
  select * into o from horsegpt.crew_offers x where x.applicant_id = a.id and x.status = 'yes';
  if o.id is null then raise exception 'HG_NO_YES: they haven''t said yes to an offer yet' using errcode = '22023'; end if;
  if a.user_id is not null then
    select c.id into v_crew from horsegpt.money_crew c where c.user_id = a.user_id and c.barn_id is not distinct from a.barn_id and (a.barn_id is not null or c.created_by = v_me) order by c.created_at limit 1;
  end if;
  if v_crew is null then
    insert into horsegpt.money_crew (created_by, barn_id, user_id, name, worker_type, pay_by, rate_cents, phone)
    values (v_me, a.barn_id, a.user_id, a.name, o.worker_type, o.pay_by, o.rate_cents, a.phone) returning id into v_crew;
  else
    update horsegpt.money_crew set worker_type = o.worker_type, pay_by = o.pay_by, rate_cents = o.rate_cents, archived_at = null where id = v_crew;
  end if;
  update horsegpt.crew_applicants set stage = 'hired', crew_id = v_crew where id = a.id;
  return v_crew;
end $$;
revoke all on function horsegpt.crew_words_ok(uuid, uuid), horsegpt.crew_may_send(uuid, uuid), horsegpt.crew_tell(uuid, uuid, text, uuid, text), horsegpt.crew_offer_words(horsegpt.crew_offers), horsegpt.crew_hire_can(uuid, uuid), horsegpt.crew_row_guard(), horsegpt.crew_meet_calendar(), horsegpt.crew_stage(uuid, text), horsegpt.crew_from_job(uuid, uuid), horsegpt.crew_offer_mark(uuid, text), horsegpt.crew_offer_answer(uuid, boolean, text), horsegpt.crew_hire(uuid) from public, anon, authenticated;
grant execute on function horsegpt.crew_hire_can(uuid, uuid), horsegpt.crew_stage(uuid, text), horsegpt.crew_from_job(uuid, uuid), horsegpt.crew_offer_mark(uuid, text), horsegpt.crew_offer_answer(uuid, boolean, text), horsegpt.crew_hire(uuid) to authenticated;

insert into core.node_sources (home_table, id_column, key_columns, entity_type, kind, kind_column, label_column, owner_column, owner_relation, private_links, on_demand, description) values
  ('crew_applicants', 'id', '{id}', 'listing_offer_order', 'crew_applicant', null, null, 'created_by', 'belongs_to', true, true, 'Somebody who asked about a job, made a node when first looked up'),
  ('crew_references', 'id', '{id}', 'listing_offer_order', 'crew_reference', null, null, 'created_by', 'belongs_to', true, true, 'A reference called about a job, made a node when first looked up'),
  ('crew_offers', 'id', '{id}', 'listing_offer_order', 'crew_offer', null, null, 'created_by', 'belongs_to', true, true, 'A job offer, made a node when first looked up'),
  ('crew_told', 'id', '{id}', 'financial_ledger_entry', 'crew_told', null, null, 'created_by', 'belongs_to', true, true, 'What a worker was told, made a node when first looked up');
create trigger crew_applicants_node after delete on horsegpt.crew_applicants for each row execute function core.sync_node_trigger();
create trigger crew_references_node after delete on horsegpt.crew_references for each row execute function core.sync_node_trigger();
create trigger crew_offers_node after delete on horsegpt.crew_offers for each row execute function core.sync_node_trigger();
create trigger crew_told_node after delete on horsegpt.crew_told for each row execute function core.sync_node_trigger();
