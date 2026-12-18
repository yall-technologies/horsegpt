-- HorseGPT day one tracks (2026-12-16). Touches only the horsegpt schema (no fleet_ops, mail or public).
--   1. Safety: reports, blocks, admin hide with a log, daily limits on reports / new pages / new horses.
--   2. Support: ready-made replies for admins.
--   3. Answer test: 100 questions, runs and results (admins only).
--   4. Knowledge search: rulebooks and results split into chunks, searchable by members.
-- Every new table has row-level security on and forced; grants go to "authenticated" only; anon gets nothing new.

-- ===========================================================================
-- 1. SAFETY
-- ===========================================================================

-- Hidden by an admin: hidden rows are seen only by their owner and by admins.
alter table horsegpt.profiles
  add column hidden_at timestamptz,
  add column hidden_by uuid references auth.users (id) on delete set null;
alter table horsegpt.animals
  add column hidden_at timestamptz,
  add column hidden_by uuid references auth.users (id) on delete set null;
create index profiles_hidden_by_idx on horsegpt.profiles (hidden_by);
create index animals_hidden_by_idx on horsegpt.animals (hidden_by);
create index profiles_owner_created_idx on horsegpt.profiles (owner_id, created_at desc);
create index animals_owner_created_idx on horsegpt.animals (owner_id, created_at desc);

-- Is this a HorseGPT account? (members cannot read other accounts directly)
create or replace function horsegpt.is_account(p_user uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from horsegpt.accounts a where a.user_id = p_user) and horsegpt.is_member();
$$;

-- blocks: the blocker no longer sees the blocked member's pages or horses.
create table horsegpt.blocks (
  blocker uuid not null default auth.uid() references auth.users (id) on delete cascade,
  blocked uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker, blocked),
  constraint blocks_not_self check (blocker <> blocked)
);
create index blocks_blocked_idx on horsegpt.blocks (blocked);
alter table horsegpt.blocks enable row level security;
alter table horsegpt.blocks force row level security;
create policy blocks_select_own on horsegpt.blocks for select to authenticated
  using (blocker = (select auth.uid()));
create policy blocks_insert_own on horsegpt.blocks for insert to authenticated
  with check (blocker = (select auth.uid()) and horsegpt.is_member() and horsegpt.is_account(blocked));
create policy blocks_delete_own on horsegpt.blocks for delete to authenticated
  using (blocker = (select auth.uid()));

-- Did the signed-in member block this owner?
create or replace function horsegpt.blocked_by_me(p_owner uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from horsegpt.blocks b where b.blocker = (select auth.uid()) and b.blocked = p_owner);
$$;

-- The signed-in member's block list, with names.
create or replace function horsegpt.my_blocks()
returns table (blocked uuid, member_no bigint, display_name text, created_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select b.blocked, a.member_no, a.first_name || ' ' || left(a.last_name, 1) || '.', b.created_at
  from horsegpt.blocks b join horsegpt.accounts a on a.user_id = b.blocked
  where b.blocker = (select auth.uid()) and horsegpt.is_member()
  order by b.created_at desc limit 500;
$$;

-- New read rules: owner always; admins see hidden (but not private) rows; members see visible, unhidden rows
-- of owners they have not blocked.
drop policy profiles_select on horsegpt.profiles;
create policy profiles_select on horsegpt.profiles for select to authenticated
  using (
    owner_id = (select auth.uid())
    or (visibility = 'members' and horsegpt.is_member()
        and ((hidden_at is null and not horsegpt.blocked_by_me(owner_id)) or horsegpt.is_admin())));
drop policy animals_select on horsegpt.animals;
create policy animals_select on horsegpt.animals for select to authenticated
  using (
    owner_id = (select auth.uid())
    or (visibility = 'members' and horsegpt.is_member()
        and ((hidden_at is null and not horsegpt.blocked_by_me(owner_id)) or horsegpt.is_admin())));

-- hidden_at / hidden_by change only through the admin function; new pages and horses have daily limits.
create or replace function horsegpt.guard_hidden_and_limits()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_limit int; v_count int;
begin
  if tg_op = 'INSERT' then
    if new.hidden_at is not null or new.hidden_by is not null then
      raise exception 'That field cannot be set' using errcode = '42501';
    end if;
    if not horsegpt.is_admin() then
      v_limit := case when tg_table_name = 'profiles' then 20 else 50 end;
      if tg_table_name = 'profiles' then
        select count(*) into v_count from horsegpt.profiles p
        where p.owner_id = new.owner_id and p.created_at > now() - interval '1 day';
      else
        select count(*) into v_count from horsegpt.animals a
        where a.owner_id = new.owner_id and a.created_at > now() - interval '1 day';
      end if;
      if v_count >= v_limit then
        raise exception 'HG_RATE_LIMIT: % a day; try again tomorrow', v_limit using errcode = '54000';
      end if;
    end if;
  elsif (new.hidden_at is distinct from old.hidden_at or new.hidden_by is distinct from old.hidden_by)
        and coalesce(current_setting('horsegpt.allow_hide', true), 'off') <> 'on' then
    raise exception 'Only an admin can hide or show this' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger profiles_guard_hidden before insert or update on horsegpt.profiles
  for each row execute function horsegpt.guard_hidden_and_limits();
create trigger animals_guard_hidden before insert or update on horsegpt.animals
  for each row execute function horsegpt.guard_hidden_and_limits();

-- reports
create table horsegpt.reports (
  id uuid primary key default gen_random_uuid(),
  reporter uuid references auth.users (id) on delete set null,
  target_kind text not null check (target_kind in ('profile', 'animal', 'member')),
  target_id uuid not null,
  target_owner uuid references auth.users (id) on delete cascade,
  reason text not null check (reason in ('spam', 'fake', 'harassment', 'animal_welfare', 'minor', 'inappropriate', 'other')),
  note text check (note is null or char_length(note) <= 1000),
  status text not null default 'open' check (status in ('open', 'hidden', 'no_action')),
  created_at timestamptz not null default now(),
  resolved_at timestamptz,
  resolved_by uuid references auth.users (id) on delete set null
);
create index reports_reporter_idx on horsegpt.reports (reporter, created_at desc);
create index reports_target_idx on horsegpt.reports (target_kind, target_id);
create index reports_target_owner_idx on horsegpt.reports (target_owner);
create index reports_resolved_by_idx on horsegpt.reports (resolved_by);
create index reports_open_idx on horsegpt.reports (created_at) where status = 'open';
create unique index reports_one_open_per_reporter on horsegpt.reports (reporter, target_kind, target_id) where status = 'open';
alter table horsegpt.reports enable row level security;
alter table horsegpt.reports force row level security;
create policy reports_select_own_or_admin on horsegpt.reports for select to authenticated
  using (reporter = (select auth.uid()) or horsegpt.is_admin());

-- report_actions: who did what, and when
create table horsegpt.report_actions (
  id uuid primary key default gen_random_uuid(),
  report_id uuid not null references horsegpt.reports (id) on delete cascade,
  action text not null check (action in ('hide', 'no_action')),
  note text check (note is null or char_length(note) <= 500),
  acted_by uuid references auth.users (id) on delete set null,
  acted_at timestamptz not null default now()
);
create index report_actions_report_idx on horsegpt.report_actions (report_id);
create index report_actions_by_idx on horsegpt.report_actions (acted_by);
create index report_actions_at_idx on horsegpt.report_actions (acted_at desc);
alter table horsegpt.report_actions enable row level security;
alter table horsegpt.report_actions force row level security;
create policy report_actions_admin_select on horsegpt.report_actions for select to authenticated
  using (horsegpt.is_admin());

-- A member reports a page, a horse or a member. Up to 10 a day (admins: no limit).
create or replace function horsegpt.report_item(p_kind text, p_id uuid, p_reason text, p_note text default null)
returns text language plpgsql volatile security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); v_owner uuid;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  if not horsegpt.is_admin() and (
       select count(*) from horsegpt.reports r
       where r.reporter = v_me and r.created_at > now() - interval '1 day') >= 10 then
    raise exception 'HG_REPORT_LIMIT: 10 reports a day; try again tomorrow' using errcode = '54000';
  end if;
  if p_reason is null or p_reason not in ('spam', 'fake', 'harassment', 'animal_welfare', 'minor', 'inappropriate', 'other') then
    raise exception 'HG_BAD_REASON: pick a reason' using errcode = '22023';
  end if;
  if p_kind = 'profile' then
    select p.owner_id into v_owner from horsegpt.profiles p where p.id = p_id and p.visibility = 'members';
  elsif p_kind = 'animal' then
    select a.owner_id into v_owner from horsegpt.animals a where a.id = p_id and a.visibility = 'members';
  elsif p_kind = 'member' then
    select a.user_id into v_owner from horsegpt.accounts a where a.user_id = p_id;
  else
    raise exception 'HG_BAD_KIND: unknown thing to report' using errcode = '22023';
  end if;
  if v_owner is null then raise exception 'HG_NOT_FOUND: nothing to report' using errcode = '22023'; end if;
  if v_owner = v_me then raise exception 'HG_OWN_ITEM: you cannot report yourself' using errcode = '22023'; end if;
  insert into horsegpt.reports (reporter, target_kind, target_id, target_owner, reason, note)
  values (v_me, p_kind, p_id, v_owner, p_reason, nullif(left(btrim(coalesce(p_note, '')), 1000), ''))
  on conflict (reporter, target_kind, target_id) where status = 'open' do nothing;
  return 'ok';
end $$;

-- Admin: the review queue, with what was reported and by whom.
create or replace function horsegpt.admin_reports(p_status text default 'open')
returns table (id uuid, target_kind text, target_id uuid, target_label text, target_href text, target_hidden boolean,
               reason text, note text, reporter_name text, owner_name text, status text, created_at timestamptz,
               resolved_at timestamptz, same_target_open int)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not horsegpt.is_admin() then
    raise exception 'Only an admin can see reports' using errcode = '42501';
  end if;
  return query
    select r.id, r.target_kind, r.target_id,
           coalesce(case r.target_kind
             when 'profile' then (select p.name from horsegpt.profiles p where p.id = r.target_id)
             when 'animal' then (select an.name from horsegpt.animals an where an.id = r.target_id)
             else (select ta.first_name || ' ' || ta.last_name from horsegpt.accounts ta where ta.user_id = r.target_id) end,
             'Removed'),
           case r.target_kind
             when 'profile' then (select '/profiles/' || p.slug from horsegpt.profiles p where p.id = r.target_id)
             when 'animal' then (select '/profiles/' || p.slug from horsegpt.animals an
                                 join horsegpt.profiles p on p.id = an.farm_id where an.id = r.target_id)
             else (select '/members/' || ta.member_no from horsegpt.accounts ta where ta.user_id = r.target_id) end,
           case r.target_kind
             when 'profile' then (select p.hidden_at is not null from horsegpt.profiles p where p.id = r.target_id)
             when 'animal' then (select an.hidden_at is not null from horsegpt.animals an where an.id = r.target_id)
             else false end,
           r.reason, r.note,
           coalesce((select ra.first_name || ' ' || ra.last_name from horsegpt.accounts ra where ra.user_id = r.reporter), 'UNKNOWN'),
           coalesce((select oa.first_name || ' ' || oa.last_name from horsegpt.accounts oa where oa.user_id = r.target_owner), 'UNKNOWN'),
           r.status, r.created_at, r.resolved_at,
           (select count(*)::int from horsegpt.reports r2
             where r2.target_kind = r.target_kind and r2.target_id = r.target_id and r2.status = 'open')
    from horsegpt.reports r
    where r.status = coalesce(p_status, r.status)
    order by r.created_at desc limit 500;
end $$;

-- Admin: hide the item (a member report hides all their member pages and horses) or take no action.
-- Every open report on the same item is closed with the same action, and each gets a log line.
create or replace function horsegpt.admin_resolve_report(p_report uuid, p_action text, p_note text default null)
returns int language plpgsql volatile security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); r horsegpt.reports%rowtype; v_n int;
begin
  if not horsegpt.is_admin() then
    raise exception 'Only an admin can act on reports' using errcode = '42501';
  end if;
  if p_action not in ('hide', 'no_action') then
    raise exception 'Unknown action' using errcode = '22023';
  end if;
  select * into r from horsegpt.reports where id = p_report for update;
  if not found or r.status <> 'open' then
    raise exception 'HG_NOT_OPEN: this report is already closed' using errcode = '22023';
  end if;
  if p_action = 'hide' then
    perform set_config('horsegpt.allow_hide', 'on', true);
    if r.target_kind = 'profile' then
      update horsegpt.profiles set hidden_at = now(), hidden_by = v_me where id = r.target_id and hidden_at is null;
    elsif r.target_kind = 'animal' then
      update horsegpt.animals set hidden_at = now(), hidden_by = v_me where id = r.target_id and hidden_at is null;
    else
      update horsegpt.profiles set hidden_at = now(), hidden_by = v_me where owner_id = r.target_id and hidden_at is null;
      update horsegpt.animals set hidden_at = now(), hidden_by = v_me where owner_id = r.target_id and hidden_at is null;
    end if;
    perform set_config('horsegpt.allow_hide', 'off', true);
  end if;
  with closed as (
    update horsegpt.reports
       set status = case when p_action = 'hide' then 'hidden' else 'no_action' end, resolved_at = now(), resolved_by = v_me
     where target_kind = r.target_kind and target_id = r.target_id and status = 'open'
     returning id)
  insert into horsegpt.report_actions (report_id, action, note, acted_by)
  select c.id, p_action, nullif(left(btrim(coalesce(p_note, '')), 500), ''), v_me from closed c;
  get diagnostics v_n = row_count;
  return v_n;
end $$;

-- Admin: the action log, newest first.
create or replace function horsegpt.admin_report_log(p_limit int default 100)
returns table (acted_at timestamptz, action text, note text, admin_name text, target_kind text, target_label text, reason text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not horsegpt.is_admin() then
    raise exception 'Only an admin can see the report log' using errcode = '42501';
  end if;
  return query
    select l.acted_at, l.action, l.note,
           coalesce((select a.first_name || ' ' || a.last_name from horsegpt.accounts a where a.user_id = l.acted_by), 'UNKNOWN'),
           r.target_kind,
           coalesce(case r.target_kind
             when 'profile' then (select p.name from horsegpt.profiles p where p.id = r.target_id)
             when 'animal' then (select an.name from horsegpt.animals an where an.id = r.target_id)
             else (select ta.first_name || ' ' || ta.last_name from horsegpt.accounts ta where ta.user_id = r.target_id) end,
             'Removed'),
           r.reason
    from horsegpt.report_actions l join horsegpt.reports r on r.id = l.report_id
    order by l.acted_at desc limit greatest(1, least(coalesce(p_limit, 100), 1000));
end $$;

-- ===========================================================================
-- 2. SUPPORT: ready-made replies (admins only)
-- ===========================================================================
create table horsegpt.support_replies (
  id uuid primary key default gen_random_uuid(),
  topic text not null unique check (topic ~ '^[a-z0-9_]{2,40}$'),
  title text not null check (char_length(btrim(title)) between 2 and 120),
  body text not null check (char_length(btrim(body)) between 2 and 4000),
  sort int not null default 100,
  updated_at timestamptz not null default now()
);
create trigger support_replies_touch before update on horsegpt.support_replies
  for each row execute function horsegpt.touch_updated_at();
alter table horsegpt.support_replies enable row level security;
alter table horsegpt.support_replies force row level security;
create policy support_replies_admin_select on horsegpt.support_replies for select to authenticated using (horsegpt.is_admin());
create policy support_replies_admin_insert on horsegpt.support_replies for insert to authenticated with check (horsegpt.is_admin());
create policy support_replies_admin_update on horsegpt.support_replies for update to authenticated
  using (horsegpt.is_admin()) with check (horsegpt.is_admin());
create policy support_replies_admin_delete on horsegpt.support_replies for delete to authenticated using (horsegpt.is_admin());

insert into horsegpt.support_replies (topic, title, body, sort) values
('forgot_password', 'Forgot password',
 E'Hi,\n\nNo problem. Resetting a password by email is not in the app yet, so we do it for you. Please reply from the email address on your account and we will send you a way to set a new password.\n\nFor your safety, we never ask for your old password.\n\nHorseGPT support', 10),
('invite_link_broken', 'Invite link does not work',
 E'Hi,\n\nSorry about that. Each invite link works once and expires after 30 days. It also stops working if the person who sent it turned it off.\n\nPlease ask the member who invited you to make a new link for your email address. If you think the link should still work, reply with the email address you used and we will look into it.\n\nHorseGPT support', 20),
('invite_wrong_email', 'Invite was sent to the wrong email',
 E'Hi,\n\nEach invite is tied to one email address, so it only works for that address. Please ask the member who invited you to make a new invite with the right email. The old link can be turned off from their Invite page.\n\nHorseGPT support', 30),
('under_18', 'Under 18',
 E'Hi,\n\nThanks for your interest in HorseGPT. Accounts are for people 18 and older, so we cannot open an account for anyone under 18.\n\nA parent or guardian who is a member can make a rider page for a young rider. Young riders are shown by initials only, never by full name.\n\nHorseGPT support', 40),
('horse_not_found', 'Horse not found',
 E'Hi,\n\nThanks for letting us know. Horse lookups search by registered name, so try the exact registered name and leave out barn names. Try fewer words too, for example the first two words of the name.\n\nIf the horse still does not show up, it may not be in our records yet. Reply with the registered name, foaling year, sire and dam, and we will check.\n\nHorseGPT support', 50),
('pedigree_wrong', 'Pedigree looks wrong',
 E'Hi,\n\nThanks for the heads-up. Please reply with the horse''s registered name, what looks wrong, and what you believe is right. A photo of the registration papers helps if you have one.\n\nWe will check the records and write back. Until then, treat the official breed registry as the final word.\n\nHorseGPT support', 60),
('delete_account', 'Delete my account',
 E'Hi,\n\nWe can delete your account and your data. Please reply from the email address on your account and confirm you want everything deleted. This removes your profile, your pages, your horses and your chats, and it cannot be undone.\n\nWe will delete or de-identify your personal data within 30 days and let you know when it is done.\n\nHorseGPT support', 70),
('report_someone', 'Report someone',
 E'Hi,\n\nThanks for telling us. You can report a page, a horse or a member right in the app: open their page and tap "Report". You can also block a member so you no longer see their pages and horses. Your block list is on your profile page.\n\nAn admin reviews every report. If anyone is in danger, call 911 first.\n\nHorseGPT support', 80),
('how_to_invite', 'How to invite someone',
 E'Hi,\n\nAny member can invite someone. Open the Invite page in the app, type the email address of the person you want to invite, and tap "Make invite link". Then send them the link by text or email. Each link works once, for that email address only.\n\nHorseGPT support', 90),
('billing', 'Billing question',
 E'Hi,\n\nThanks for asking. Paid plans are not open yet, so there is nothing to pay and nothing will be charged. We will tell members before any paid plan starts.\n\nHorseGPT support', 100);

-- ===========================================================================
-- 3. ANSWER TEST (admins only)
-- ===========================================================================
create table horsegpt.answer_test_questions (
  id bigint primary key generated always as identity,
  question text not null unique check (char_length(btrim(question)) between 5 and 500),
  topic text not null check (topic ~ '^[a-z_]{2,40}$'),
  expects_source boolean not null default false,
  expected_contains text[] check (expected_contains is null or cardinality(expected_contains) between 1 and 10),
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create table horsegpt.answer_test_runs (
  id uuid primary key default gen_random_uuid(),
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  model text check (model is null or char_length(model) <= 120),
  passed int check (passed is null or passed >= 0),
  total int check (total is null or total >= 0),
  notes text check (notes is null or char_length(notes) <= 2000),
  started_by uuid references auth.users (id) on delete set null
);
create index answer_test_runs_started_idx on horsegpt.answer_test_runs (started_at desc);
create index answer_test_runs_started_by_idx on horsegpt.answer_test_runs (started_by);
create table horsegpt.answer_test_results (
  run_id uuid not null references horsegpt.answer_test_runs (id) on delete cascade,
  question_id bigint not null references horsegpt.answer_test_questions (id) on delete cascade,
  answer text check (answer is null or char_length(answer) <= 20000),
  cited boolean not null default false,
  sources jsonb not null default '[]'::jsonb,
  passed boolean not null default false,
  model text check (model is null or char_length(model) <= 120),
  ms int check (ms is null or ms >= 0),
  created_at timestamptz not null default now(),
  primary key (run_id, question_id)
);
create index answer_test_results_question_idx on horsegpt.answer_test_results (question_id);

alter table horsegpt.answer_test_questions enable row level security;
alter table horsegpt.answer_test_questions force row level security;
alter table horsegpt.answer_test_runs enable row level security;
alter table horsegpt.answer_test_runs force row level security;
alter table horsegpt.answer_test_results enable row level security;
alter table horsegpt.answer_test_results force row level security;
create policy answer_test_questions_admin_select on horsegpt.answer_test_questions for select to authenticated using (horsegpt.is_admin());
create policy answer_test_questions_admin_insert on horsegpt.answer_test_questions for insert to authenticated with check (horsegpt.is_admin());
create policy answer_test_questions_admin_update on horsegpt.answer_test_questions for update to authenticated
  using (horsegpt.is_admin()) with check (horsegpt.is_admin());
create policy answer_test_questions_admin_delete on horsegpt.answer_test_questions for delete to authenticated using (horsegpt.is_admin());
create policy answer_test_runs_admin_select on horsegpt.answer_test_runs for select to authenticated using (horsegpt.is_admin());
create policy answer_test_results_admin_select on horsegpt.answer_test_results for select to authenticated using (horsegpt.is_admin());

create or replace function horsegpt.answer_test_start(p_model text)
returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare v_id uuid;
begin
  if not horsegpt.is_admin() then raise exception 'Only an admin can run the answer test' using errcode = '42501'; end if;
  insert into horsegpt.answer_test_runs (model, started_by) values (left(p_model, 120), (select auth.uid()))
  returning id into v_id;
  return v_id;
end $$;

create or replace function horsegpt.answer_test_record(
  p_run uuid, p_question bigint, p_answer text, p_cited boolean, p_sources jsonb,
  p_passed boolean, p_model text default null, p_ms int default null)
returns void language plpgsql volatile security definer set search_path = '' as $$
begin
  if not horsegpt.is_admin() then raise exception 'Only an admin can run the answer test' using errcode = '42501'; end if;
  if not exists (select 1 from horsegpt.answer_test_runs r where r.id = p_run and r.finished_at is null) then
    raise exception 'HG_RUN_CLOSED: that test run is finished or missing' using errcode = '22023';
  end if;
  insert into horsegpt.answer_test_results (run_id, question_id, answer, cited, sources, passed, model, ms)
  values (p_run, p_question, left(p_answer, 20000), coalesce(p_cited, false), coalesce(p_sources, '[]'::jsonb),
          coalesce(p_passed, false), left(p_model, 120), p_ms)
  on conflict (run_id, question_id) do update
    set answer = excluded.answer, cited = excluded.cited, sources = excluded.sources, passed = excluded.passed,
        model = excluded.model, ms = excluded.ms, created_at = now();
end $$;

-- Closes a run and counts passed / total from its recorded results.
create or replace function horsegpt.answer_test_finish(p_run uuid, p_notes text default null)
returns table (passed int, total int)
language plpgsql volatile security definer set search_path = '' as $$
begin
  if not horsegpt.is_admin() then raise exception 'Only an admin can run the answer test' using errcode = '42501'; end if;
  update horsegpt.answer_test_runs r
     set finished_at = now(),
         passed = (select count(*)::int from horsegpt.answer_test_results x where x.run_id = p_run and x.passed),
         total = (select count(*)::int from horsegpt.answer_test_results x where x.run_id = p_run),
         notes = left(p_notes, 2000)
   where r.id = p_run and r.finished_at is null;
  if not found then raise exception 'HG_RUN_CLOSED: that test run is finished or missing' using errcode = '22023'; end if;
  return query select r.passed, r.total from horsegpt.answer_test_runs r where r.id = p_run;
end $$;

-- 100 questions a rider, breeder or trainer would ask. Horses named here are real, well-known Quarter Horses;
-- whether each one is in our registry copy is what the test finds out. expected_contains is set only where
-- the fact is long settled; everything else is scored on citing a source.
insert into horsegpt.answer_test_questions (question, topic, expects_source, expected_contains) values
-- pedigrees, sires, dams, foals (30)
('Who is the sire of Dash For Cash?', 'pedigree', true, null),
('Who is the dam of Dash For Cash?', 'pedigree', true, array['Find A Buyer']),
('Show me the pedigree of Dash For Cash.', 'pedigree', true, null),
('List some foals out of Dash For Cash.', 'pedigree', true, null),
('Who is the sire of Frenchmans Guy?', 'pedigree', true, array['Sun Frost']),
('Who is the dam of Frenchmans Guy?', 'pedigree', true, null),
('Show me the pedigree of Frenchmans Guy.', 'pedigree', true, null),
('What foals are by Frenchmans Guy?', 'pedigree', true, null),
('Who is the sire of Firewater Flit?', 'pedigree', true, null),
('Who is the dam of Firewater Flit?', 'pedigree', true, null),
('Show me the pedigree of Firewater Flit.', 'pedigree', true, null),
('Who is the sire of Corona Cartel?', 'pedigree', true, array['Holland Ease']),
('Who is the dam of Corona Cartel?', 'pedigree', true, null),
('List foals by Corona Cartel.', 'pedigree', true, null),
('Show me the pedigree of Shawne Bay.', 'pedigree', true, null),
('Who is the sire of Shawne Bay?', 'pedigree', true, null),
('What horses are out of Shawne Bay?', 'pedigree', true, null),
('Who is the sire of Easy Jet?', 'pedigree', true, array['Jet Deck']),
('Who is the sire of Doc Bar?', 'pedigree', true, array['Lightning Bar']),
('Who is the sire of Peppy San Badger?', 'pedigree', true, array['Mr San Peppy']),
('Show me the pedigree of Guns R For Thunder.', 'pedigree', true, null),
('Who is the dam of Guns R For Thunder?', 'pedigree', true, null),
('Who is the grandsire of Frenchmans Guy on the top side?', 'pedigree', true, null),
('Who is the damsire of Corona Cartel?', 'pedigree', true, null),
('Is Dash For Cash in the pedigree of Frenchmans Guy?', 'pedigree', true, null),
('What are the first three generations of Easy Jet''s pedigree?', 'pedigree', true, null),
('Find horses named Fame in the registry.', 'pedigree', true, null),
('Find a horse called Dash Ta Fame and show its sire and dam.', 'pedigree', true, null),
('Who is the sire of Sun Frost?', 'pedigree', true, null),
('What year was Frenchmans Guy foaled?', 'pedigree', true, null),
-- barrel racing rules (20)
('How do NBHA divisions work?', 'barrel_rules', true, null),
('What does 4D mean in barrel racing?', 'barrel_rules', true, null),
('How far apart are the divisions in a 4D barrel race?', 'barrel_rules', true, null),
('What is the time split between 1D and 2D in a half-second 4D?', 'barrel_rules', true, null),
('What is the penalty for knocking over a barrel in NBHA?', 'barrel_rules', true, null),
('Is breaking the pattern a no time in barrel racing?', 'barrel_rules', true, null),
('What is the standard barrel pattern size?', 'barrel_rules', true, null),
('How close can the barrels be to the arena fence?', 'barrel_rules', true, null),
('Can a rider touch a barrel with their hand in NBHA?', 'barrel_rules', true, null),
('What is the NBHA youth age cutoff?', 'barrel_rules', true, null),
('What is the difference between an open and a youth division at an NBHA show?', 'barrel_rules', true, null),
('How are ties broken in a 4D barrel race?', 'barrel_rules', true, null),
('What is a 5D barrel race?', 'barrel_rules', true, null),
('How is prize money split across divisions in a 4D?', 'barrel_rules', true, null),
('Do NBHA rules require a helmet for youth riders?', 'barrel_rules', true, null),
('What is a side pot in barrel racing?', 'barrel_rules', true, null),
('What equipment is not allowed in NBHA barrel racing?', 'barrel_rules', true, null),
('What happens if my horse refuses to enter the arena?', 'barrel_rules', true, null),
('How does a rider qualify for the NBHA World Championships?', 'barrel_rules', true, null),
('What are the NBHA rules for running a horse twice in the same class?', 'barrel_rules', true, null),
-- WPRA / PRCA rules (12)
('What is the penalty for a knocked barrel in WPRA barrel racing?', 'rodeo_rules', true, null),
('How does WPRA count earnings toward the world standings?', 'rodeo_rules', true, null),
('What is a WPRA permit and how do I fill it?', 'rodeo_rules', true, null),
('How many rodeos count toward the WPRA standings?', 'rodeo_rules', true, null),
('Who qualifies for the National Finals Rodeo in barrel racing?', 'rodeo_rules', true, null),
('What is the PRCA rule on turning out of a rodeo?', 'rodeo_rules', true, null),
('What is a time barrier in PRCA tie-down roping?', 'rodeo_rules', true, null),
('What are the WPRA rules for using a different horse in the short round?', 'rodeo_rules', true, null),
('How are WPRA circuit finals qualifiers picked?', 'rodeo_rules', true, null),
('What does the PRCA consider a no time in steer wrestling?', 'rodeo_rules', true, null),
('How does WPRA handle a rerun when the timer fails?', 'rodeo_rules', true, null),
('What dress code does WPRA require at rodeos?', 'rodeo_rules', true, null),
-- horse care basics (18)
('How much hay does a 1,100 pound horse need each day?', 'care', false, null),
('What are the signs of colic in a horse?', 'care', false, null),
('How often should a horse see the farrier?', 'care', false, null),
('What is a normal temperature for an adult horse?', 'care', false, null),
('How do I take my horse''s pulse?', 'care', false, null),
('How often should I deworm my horse?', 'care', false, null),
('What core vaccines does a horse need each year?', 'care', false, null),
('How much water does a horse drink a day in summer?', 'care', false, null),
('How do I cool down a barrel horse after a run?', 'care', false, null),
('What should be in a horse first-aid kit for the trailer?', 'care', false, null),
('How do I check if my horse is dehydrated?', 'care', false, null),
('What are signs of laminitis?', 'care', false, null),
('How long can a horse safely ride in a trailer before a break?', 'care', false, null),
('When should a horse''s teeth be floated?', 'care', false, null),
('What is a body condition score for horses?', 'care', false, null),
('How should I bring a horse back into work after time off?', 'care', false, null),
('What paperwork do I need to haul a horse across state lines?', 'care', false, null),
('How do I tell if a saddle fits my horse?', 'care', false, null),
-- farms, events and member pages (10)
('Find barrel racing farms in Texas on HorseGPT.', 'member_pages', true, null),
('Are there any barrel race events listed on HorseGPT?', 'member_pages', true, null),
('Find trainers on HorseGPT who list barrel racing.', 'member_pages', true, null),
('Show me event producers on HorseGPT.', 'member_pages', true, null),
('Find a tack business on HorseGPT.', 'member_pages', true, null),
('Which farms on HorseGPT list horses for breeding?', 'member_pages', true, null),
('Find riders on HorseGPT from Oklahoma.', 'member_pages', true, null),
('Is there a farm page on HorseGPT for a ranch in Wyoming?', 'member_pages', true, null),
('Find upcoming events on HorseGPT in Utah.', 'member_pages', true, null),
('Search HorseGPT member pages for "performance horses".', 'member_pages', true, null),
-- how to use HorseGPT (10)
('How do I make a page for my farm?', 'app_help', false, null),
('How do I add a horse to my farm page?', 'app_help', false, null),
('How do I invite a friend to HorseGPT?', 'app_help', false, null),
('How do I look up a horse''s pedigree?', 'app_help', false, null),
('How do I set up my profile?', 'app_help', false, null),
('Can I make a page for my kid who rides?', 'app_help', false, null),
('How do I report a page that looks fake?', 'app_help', false, null),
('How do I put HorseGPT on my phone''s home screen?', 'app_help', false, null),
('How do I delete my data?', 'app_help', false, null),
('How many questions can I ask in a day?', 'app_help', false, null);

-- ===========================================================================
-- 4. KNOWLEDGE SEARCH: rulebooks and results (members read, admins write)
-- ===========================================================================
create table horsegpt.knowledge_sources (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(btrim(title)) between 2 and 200),
  publisher text check (publisher is null or char_length(publisher) <= 120),
  year int check (year is null or year between 1900 and 2100),
  url text not null check (url ~ '^https?://[^ ]+$' and char_length(url) <= 500),
  kind text not null default 'other' check (kind in ('rulebook', 'results', 'other')),
  added_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);
create index knowledge_sources_added_by_idx on horsegpt.knowledge_sources (added_by);
create table horsegpt.knowledge_chunks (
  id uuid primary key default gen_random_uuid(),
  source_id uuid not null references horsegpt.knowledge_sources (id) on delete cascade,
  seq int not null check (seq >= 0),
  heading text check (heading is null or char_length(heading) <= 300),
  body text not null check (char_length(btrim(body)) between 1 and 6000),
  tsv tsvector generated always as (to_tsvector('english', coalesce(heading, '') || ' ' || body)) stored,
  unique (source_id, seq)
);
create index knowledge_chunks_tsv_idx on horsegpt.knowledge_chunks using gin (tsv);

alter table horsegpt.knowledge_sources enable row level security;
alter table horsegpt.knowledge_sources force row level security;
alter table horsegpt.knowledge_chunks enable row level security;
alter table horsegpt.knowledge_chunks force row level security;
create policy knowledge_sources_member_select on horsegpt.knowledge_sources for select to authenticated using (horsegpt.is_member());
create policy knowledge_sources_admin_insert on horsegpt.knowledge_sources for insert to authenticated with check (horsegpt.is_admin());
create policy knowledge_sources_admin_update on horsegpt.knowledge_sources for update to authenticated
  using (horsegpt.is_admin()) with check (horsegpt.is_admin());
create policy knowledge_sources_admin_delete on horsegpt.knowledge_sources for delete to authenticated using (horsegpt.is_admin());
create policy knowledge_chunks_member_select on horsegpt.knowledge_chunks for select to authenticated using (horsegpt.is_member());
create policy knowledge_chunks_admin_insert on horsegpt.knowledge_chunks for insert to authenticated with check (horsegpt.is_admin());
create policy knowledge_chunks_admin_update on horsegpt.knowledge_chunks for update to authenticated
  using (horsegpt.is_admin()) with check (horsegpt.is_admin());
create policy knowledge_chunks_admin_delete on horsegpt.knowledge_chunks for delete to authenticated using (horsegpt.is_admin());

create or replace function horsegpt.knowledge_search(p_q text, p_limit int default 8)
returns table (chunk_id uuid, source_id uuid, heading text, body text, rank real,
               title text, publisher text, year int, url text, kind text)
language sql stable security definer set search_path = '' as $$
  with q as (select websearch_to_tsquery('english', left(coalesce(p_q, ''), 300)) as tsq)
  select c.id, s.id, c.heading, c.body, ts_rank_cd(c.tsv, q.tsq) as rank,
         s.title, s.publisher, s.year, s.url, s.kind
  from q, horsegpt.knowledge_chunks c join horsegpt.knowledge_sources s on s.id = c.source_id
  where horsegpt.is_member() and c.tsv @@ q.tsq
  order by rank desc, c.seq
  limit greatest(1, least(coalesce(p_limit, 8), 20));
$$;

-- ===========================================================================
-- grants (RLS still decides rows). Nothing new for anon.
-- ===========================================================================
grant select, insert, delete on horsegpt.blocks to authenticated;
grant select on horsegpt.reports to authenticated;
grant select on horsegpt.report_actions to authenticated;
grant select, insert, update, delete on horsegpt.support_replies to authenticated;
grant select, insert, update, delete on horsegpt.answer_test_questions to authenticated;
grant select on horsegpt.answer_test_runs to authenticated;
grant select on horsegpt.answer_test_results to authenticated;
grant select, insert, update, delete on horsegpt.knowledge_sources to authenticated;
grant select, insert (source_id, seq, heading, body), update (heading, body, seq), delete on horsegpt.knowledge_chunks to authenticated;
grant all on horsegpt.blocks, horsegpt.reports, horsegpt.report_actions, horsegpt.support_replies,
  horsegpt.answer_test_questions, horsegpt.answer_test_runs, horsegpt.answer_test_results,
  horsegpt.knowledge_sources, horsegpt.knowledge_chunks to service_role;

revoke all on function horsegpt.is_account(uuid), horsegpt.blocked_by_me(uuid), horsegpt.my_blocks(),
  horsegpt.guard_hidden_and_limits(), horsegpt.report_item(text, uuid, text, text), horsegpt.admin_reports(text),
  horsegpt.admin_resolve_report(uuid, text, text), horsegpt.admin_report_log(int),
  horsegpt.answer_test_start(text), horsegpt.answer_test_record(uuid, bigint, text, boolean, jsonb, boolean, text, int),
  horsegpt.answer_test_finish(uuid, text), horsegpt.knowledge_search(text, int)
  from public, anon, authenticated;
grant execute on function horsegpt.is_account(uuid), horsegpt.blocked_by_me(uuid), horsegpt.my_blocks(),
  horsegpt.report_item(text, uuid, text, text), horsegpt.admin_reports(text),
  horsegpt.admin_resolve_report(uuid, text, text), horsegpt.admin_report_log(int),
  horsegpt.answer_test_start(text), horsegpt.answer_test_record(uuid, bigint, text, boolean, jsonb, boolean, text, int),
  horsegpt.answer_test_finish(uuid, text), horsegpt.knowledge_search(text, int)
  to authenticated;
