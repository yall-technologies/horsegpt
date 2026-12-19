-- StatBook trust in the numbers: Phase 3 Track C, change files RS-C2 (confirm, flag, appeal), RS-C3 (confirm my horse),
-- RS-C4 (This is me claims), RS-C5 (rider opt-in and results-up alerts sent), RS-C7 (entry fees) and RS-C20 (correction
-- requests with each association's window as data). Walkthrough Dec 18 (00:29 to 00:39): riders add runs, others in the
-- drag confirm or flag them, a set number of confirmations (Admin setting) approves, disputes go to review and appeal.
-- A rider-added run approved by riders shows 'Confirmed by riders', never 'Official'.
-- Additive: new tables and functions only. Undo: undo/UNDO_20261219073200_horsegpt_statbook_trust.sql. Only horsegpt.

-- Number setting read by these functions (the row is required; a missing row stops the call, never a silent default).
create function horsegpt.results_setting_int(p_key text) returns int
  language plpgsql stable security definer set search_path = '' as $$
declare v jsonb;
begin
  select s.value into v from horsegpt.system_settings s where s.key = p_key;
  if v is null or jsonb_typeof(v) <> 'number' then raise exception 'HG_SETTING: % is missing', p_key using errcode = '22023'; end if;
  return (v #>> '{}')::int;
end $$;
alter function horsegpt.results_setting_int(text) owner to postgres;
revoke all on function horsegpt.results_setting_int(text) from public, anon;
grant execute on function horsegpt.results_setting_int(text) to authenticated, service_role;

-- 1. Confirm, flag and appeal (RS-C2).
create table horsegpt.result_reviews (
  id uuid primary key default gen_random_uuid(),
  run_id uuid not null references horsegpt.app_runs (id) on delete cascade,
  kind text not null check (kind in ('confirm', 'flag', 'appeal', 'decision', 'auto')),  -- auto: an automatic check (20261219074100)
  member_id uuid not null default auth.uid(),
  note text check (note is null or char_length(note) <= 1000),
  evidence_upload_id uuid,
  decision text check (decision is null or decision in ('verified', 'rejected')),
  client_uuid uuid unique,
  created_at timestamptz not null default now()
);
create unique index result_reviews_one_vote on horsegpt.result_reviews (run_id, member_id) where kind in ('confirm', 'flag');
create index result_reviews_run on horsegpt.result_reviews (run_id);
alter table horsegpt.result_reviews owner to postgres;
alter table horsegpt.result_reviews enable row level security;
alter table horsegpt.result_reviews force row level security;
revoke all on horsegpt.result_reviews from public, anon, authenticated;
grant select on horsegpt.result_reviews to authenticated;
grant all on horsegpt.result_reviews to service_role;
-- Flags, votes and appeal notes: the parties (the run's owner and the member who wrote the row) and admins (Section 3.2).
create policy result_reviews_parties on horsegpt.result_reviews for select to authenticated using (
  member_id = (select auth.uid()) or horsegpt.is_admin()
  or exists (select 1 from horsegpt.app_runs r where r.id = run_id and r.owner_id = (select auth.uid())));

-- Review state of a run, worked out from every row (two offline confirms and a flag all count).
create function horsegpt.run_review_state(p_run uuid)
returns table (confirms int, flags int, appeals int, needed int, decided text)
  language sql stable security definer set search_path = '' as $$
  select (count(*) filter (where kind = 'confirm'))::int, (count(*) filter (where kind in ('flag', 'auto')))::int,
         (count(*) filter (where kind = 'appeal'))::int, horsegpt.results_setting_int('results_confirmations_to_approve'),
         (select d.decision from horsegpt.result_reviews d where d.run_id = p_run and d.kind = 'decision' order by d.created_at desc limit 1)
    from horsegpt.result_reviews where run_id = p_run;
$$;
alter function horsegpt.run_review_state(uuid) owner to postgres;
revoke all on function horsegpt.run_review_state(uuid) from public, anon;
grant execute on function horsegpt.run_review_state(uuid) to authenticated, service_role;

-- Puts the run's verification in step with its reviews: an admin decision wins; any open flag sends it to review;
-- enough confirmations approve it.
create function horsegpt.run_review_apply(p_run uuid) returns text
  language plpgsql security definer set search_path = '' as $$
declare s record; v text;
begin
  select * into s from horsegpt.run_review_state(p_run);
  v := case when s.decided is not null and s.appeals = 0 then s.decided
            when s.flags > 0 or s.appeals > 0 then 'pending'
            when s.confirms >= s.needed then 'verified'
            else 'unverified' end;
  update horsegpt.app_runs set verification = v,
         verified_at = case when v = 'verified' then now() else null end
   where id = p_run and verification is distinct from v;
  return v;
end $$;
alter function horsegpt.run_review_apply(uuid) owner to postgres;
revoke all on function horsegpt.run_review_apply(uuid) from public, anon, authenticated;

create function horsegpt.review_run(p_run uuid, p_kind text, p_note text, p_evidence uuid, p_client uuid) returns text
  language plpgsql security definer set search_path = '' as $$
declare r horsegpt.app_runs%rowtype;
begin
  if not horsegpt.is_member() then raise exception 'Sign in to confirm or flag a run' using errcode = '42501'; end if;
  if not horsegpt.results_switch_on('results_review_votes') then raise exception 'HG_OFF: reviews are paused' using errcode = '22023'; end if;
  if p_kind not in ('confirm', 'flag') then raise exception 'HG_BAD_VALUE: confirm or flag' using errcode = '22023'; end if;
  if p_client is not null and exists (select 1 from horsegpt.result_reviews where client_uuid = p_client) then
    return horsegpt.run_review_apply(p_run);
  end if;
  select * into r from horsegpt.app_runs where id = p_run;
  if not found then raise exception 'HG_NOT_FOUND: no such run' using errcode = '22023'; end if;
  if r.owner_id = (select auth.uid()) then raise exception 'HG_OWN_RUN: someone else in the drag confirms your run' using errcode = '22023'; end if;
  if r.audience not in ('public', 'members') and not horsegpt.is_admin() then
    raise exception 'HG_NOT_FOUND: no such run' using errcode = '22023';
  end if;
  if p_kind = 'flag' and char_length(coalesce(btrim(p_note), '')) < 5 then
    raise exception 'HG_REASON: say what is wrong in a few words' using errcode = '22023';
  end if;
  insert into horsegpt.result_reviews (run_id, kind, note, evidence_upload_id, client_uuid)
  values (p_run, p_kind, nullif(left(btrim(coalesce(p_note, '')), 1000), ''), p_evidence, p_client)
  on conflict (run_id, member_id) where kind in ('confirm', 'flag')
  do update set kind = excluded.kind, note = excluded.note, evidence_upload_id = excluded.evidence_upload_id, created_at = now();
  return horsegpt.run_review_apply(p_run);
end $$;
alter function horsegpt.review_run(uuid, text, text, uuid, uuid) owner to postgres;
revoke all on function horsegpt.review_run(uuid, text, text, uuid, uuid) from public, anon;
grant execute on function horsegpt.review_run(uuid, text, text, uuid, uuid) to authenticated, service_role;

-- The run's owner takes back a vote they did not mean, within the undo time (Admin setting): handled in the app by
-- calling review_run again with the other kind; a member can also remove their own vote.
create function horsegpt.unreview_run(p_run uuid) returns text
  language plpgsql security definer set search_path = '' as $$
begin
  delete from horsegpt.result_reviews where run_id = p_run and member_id = (select auth.uid()) and kind in ('confirm', 'flag');
  return horsegpt.run_review_apply(p_run);
end $$;
alter function horsegpt.unreview_run(uuid) owner to postgres;
revoke all on function horsegpt.unreview_run(uuid) from public, anon;
grant execute on function horsegpt.unreview_run(uuid) to authenticated, service_role;

create function horsegpt.appeal_run(p_run uuid, p_reason text) returns text
  language plpgsql security definer set search_path = '' as $$
declare v_last timestamptz;
begin
  if not exists (select 1 from horsegpt.app_runs r where r.id = p_run and (r.owner_id = (select auth.uid())
                 or (r.animal_id is not null and horsegpt.can_edit_animal(r.animal_id)))) then
    raise exception 'Only the rider or the horse''s owner can appeal' using errcode = '42501';
  end if;
  if char_length(coalesce(btrim(p_reason), '')) < 5 then raise exception 'HG_REASON: say why it should stand' using errcode = '22023'; end if;
  select max(created_at) into v_last from horsegpt.result_reviews where run_id = p_run and kind in ('flag', 'auto', 'decision');
  if v_last is null then raise exception 'HG_NOTHING: there is nothing to appeal' using errcode = '22023'; end if;
  if v_last < now() - make_interval(days => horsegpt.results_setting_int('results_appeal_days')) then
    raise exception 'HG_LATE: the appeal window has closed' using errcode = '22023';
  end if;
  insert into horsegpt.result_reviews (run_id, kind, note) values (p_run, 'appeal', left(btrim(p_reason), 1000));
  return horsegpt.run_review_apply(p_run);
end $$;
alter function horsegpt.appeal_run(uuid, text) owner to postgres;
revoke all on function horsegpt.appeal_run(uuid, text) from public, anon;
grant execute on function horsegpt.appeal_run(uuid, text) to authenticated, service_role;

-- Admin decision on a disputed or appealed run, logged; it closes open appeals.
create function horsegpt.admin_decide_run(p_run uuid, p_decision text, p_reason text) returns text
  language plpgsql security definer set search_path = '' as $$
declare v_before text;
begin
  if not horsegpt.is_admin() then raise exception 'Only an admin can decide this' using errcode = '42501'; end if;
  if p_decision not in ('verified', 'rejected') then raise exception 'HG_BAD_VALUE: verified or rejected' using errcode = '22023'; end if;
  if char_length(coalesce(btrim(p_reason), '')) < 5 then raise exception 'HG_REASON: write a reason' using errcode = '22023'; end if;
  select verification into v_before from horsegpt.app_runs where id = p_run;
  if not found then raise exception 'HG_NOT_FOUND: no such run' using errcode = '22023'; end if;
  delete from horsegpt.result_reviews where run_id = p_run and kind = 'appeal';
  insert into horsegpt.result_reviews (run_id, kind, note, decision) values (p_run, 'decision', left(btrim(p_reason), 1000), p_decision);
  perform horsegpt.audit_write('results.run_decision', 'app_run', p_run::text, jsonb_build_object('verification', v_before),
                               jsonb_build_object('verification', p_decision), p_reason);
  return horsegpt.run_review_apply(p_run);
end $$;
alter function horsegpt.admin_decide_run(uuid, text, text) owner to postgres;
revoke all on function horsegpt.admin_decide_run(uuid, text, text) from public, anon;
grant execute on function horsegpt.admin_decide_run(uuid, text, text) to authenticated, service_role;

-- 2. Confirm my horse (RS-C3): a published result line (source and ref) linked to a horse after the rider confirms.
create table horsegpt.result_horse_links (
  id uuid primary key default gen_random_uuid(),
  source text not null check (source ~ '^[a-z0-9_]{2,40}$'),
  ref text not null check (char_length(ref) between 1 and 200),
  animal_id uuid not null references horsegpt.animals (id) on delete cascade,
  barn_name text check (barn_name is null or char_length(barn_name) <= 120),
  linked_by uuid not null default auth.uid(),
  created_at timestamptz not null default now(),
  unique (source, ref, animal_id)
);
alter table horsegpt.result_horse_links owner to postgres;
alter table horsegpt.result_horse_links enable row level security;
alter table horsegpt.result_horse_links force row level security;
revoke all on horsegpt.result_horse_links from public, anon, authenticated;
grant select on horsegpt.result_horse_links to anon, authenticated;
grant all on horsegpt.result_horse_links to service_role;
-- Read follows the horse: members who can see the horse; visitors when the horse is Public.
create policy result_horse_links_read on horsegpt.result_horse_links for select to authenticated using (horsegpt.can_view_animal(animal_id)
  or exists (select 1 from horsegpt.animals a where a.id = animal_id and a.audience = 'public' and a.hidden_at is null));
create policy result_horse_links_public on horsegpt.result_horse_links for select to anon using (horsegpt.results_switch_on('visitors_results')
  and exists (select 1 from horsegpt.animals a where a.id = animal_id and a.audience = 'public' and a.hidden_at is null));

create function horsegpt.link_result_to_horse(p_source text, p_ref text, p_animal uuid, p_barn_name text) returns uuid
  language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  if not horsegpt.results_switch_on('results_confirm_my_horse') then raise exception 'HG_OFF: paused' using errcode = '22023'; end if;
  if not (horsegpt.can_edit_animal(p_animal) or horsegpt.is_admin()) then
    raise exception 'Only the horse''s owner or rider can link it' using errcode = '42501';
  end if;
  insert into horsegpt.result_horse_links (source, ref, animal_id, barn_name)
  values (p_source, left(p_ref, 200), p_animal, nullif(left(btrim(coalesce(p_barn_name, '')), 120), ''))
  on conflict (source, ref, animal_id) do update set barn_name = excluded.barn_name
  returning id into v_id;
  return v_id;
end $$;
alter function horsegpt.link_result_to_horse(text, text, uuid, text) owner to postgres;
revoke all on function horsegpt.link_result_to_horse(text, text, uuid, text) from public, anon;
grant execute on function horsegpt.link_result_to_horse(text, text, uuid, text) to authenticated, service_role;

create function horsegpt.unlink_result_horse(p_link uuid) returns void
  language plpgsql security definer set search_path = '' as $$
begin
  delete from horsegpt.result_horse_links l where l.id = p_link and (l.linked_by = (select auth.uid()) or horsegpt.is_admin()
    or horsegpt.can_edit_animal(l.animal_id));
end $$;
alter function horsegpt.unlink_result_horse(uuid) owner to postgres;
revoke all on function horsegpt.unlink_result_horse(uuid) from public, anon;
grant execute on function horsegpt.unlink_result_horse(uuid) to authenticated, service_role;

-- 3. This is me (RS-C4): a member claims one or several rider records; an admin decides, logged.
create table horsegpt.rider_record_claims (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null default auth.uid(),
  source text not null check (source ~ '^[a-z0-9_]{2,40}$'),
  ref text not null check (char_length(ref) between 1 and 200),
  rider_name text not null check (char_length(btrim(rider_name)) between 1 and 120),
  member_no text check (member_no is null or char_length(member_no) <= 40),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  reason text check (reason is null or char_length(reason) <= 1000),
  decided_by uuid,
  decided_at timestamptz,
  client_uuid uuid unique,
  created_at timestamptz not null default now(),
  unique (member_id, source, ref)
);
alter table horsegpt.rider_record_claims owner to postgres;
alter table horsegpt.rider_record_claims enable row level security;
alter table horsegpt.rider_record_claims force row level security;
revoke all on horsegpt.rider_record_claims from public, anon, authenticated;
grant select on horsegpt.rider_record_claims to authenticated;
grant all on horsegpt.rider_record_claims to service_role;
create policy rider_record_claims_read on horsegpt.rider_record_claims for select to authenticated
  using (member_id = (select auth.uid()) or horsegpt.is_admin());

create function horsegpt.claim_rider_record(p_source text, p_ref text, p_name text, p_member_no text, p_client uuid) returns uuid
  language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  if not horsegpt.is_member() then raise exception 'Sign in to claim your records' using errcode = '42501'; end if;
  if not horsegpt.results_switch_on('results_rider_claims') then raise exception 'HG_OFF: claims are paused' using errcode = '22023'; end if;
  select id into v_id from horsegpt.rider_record_claims where client_uuid = p_client and member_id = (select auth.uid());
  if found then return v_id; end if;
  insert into horsegpt.rider_record_claims (source, ref, rider_name, member_no, client_uuid)
  values (p_source, left(p_ref, 200), left(btrim(p_name), 120), nullif(left(btrim(coalesce(p_member_no, '')), 40), ''), p_client)
  on conflict (member_id, source, ref) do update set member_no = coalesce(excluded.member_no, horsegpt.rider_record_claims.member_no)
  returning id into v_id;
  return v_id;
end $$;
alter function horsegpt.claim_rider_record(text, text, text, text, uuid) owner to postgres;
revoke all on function horsegpt.claim_rider_record(text, text, text, text, uuid) from public, anon;
grant execute on function horsegpt.claim_rider_record(text, text, text, text, uuid) to authenticated, service_role;

create function horsegpt.admin_decide_record_claim(p_claim uuid, p_status text, p_reason text) returns void
  language plpgsql security definer set search_path = '' as $$
declare v_before text;
begin
  if not horsegpt.is_admin() then raise exception 'Only an admin can decide claims' using errcode = '42501'; end if;
  if p_status not in ('approved', 'rejected') then raise exception 'HG_BAD_VALUE: approved or rejected' using errcode = '22023'; end if;
  if char_length(coalesce(btrim(p_reason), '')) < 5 then raise exception 'HG_REASON: write a reason' using errcode = '22023'; end if;
  select status into v_before from horsegpt.rider_record_claims where id = p_claim for update;
  if not found then raise exception 'HG_NOT_FOUND: no such claim' using errcode = '22023'; end if;
  update horsegpt.rider_record_claims set status = p_status, reason = left(btrim(p_reason), 1000), decided_by = (select auth.uid()), decided_at = now()
   where id = p_claim;
  perform horsegpt.audit_write('results.claim_decision', 'rider_claim', p_claim::text, jsonb_build_object('status', v_before),
                               jsonb_build_object('status', p_status), p_reason);
end $$;
alter function horsegpt.admin_decide_record_claim(uuid, text, text) owner to postgres;
revoke all on function horsegpt.admin_decide_record_claim(uuid, text, text) from public, anon;
grant execute on function horsegpt.admin_decide_record_claim(uuid, text, text) to authenticated, service_role;

-- 4. Rider opt-in (RS-C5, catalog 189) and results-up alerts sent (one per member, event and kind; server only).
create table horsegpt.result_consents (
  result_id uuid primary key references horsegpt.results (id) on delete cascade,
  member_id uuid not null default auth.uid(),
  created_at timestamptz not null default now()
);
alter table horsegpt.result_consents owner to postgres;
alter table horsegpt.result_consents enable row level security;
alter table horsegpt.result_consents force row level security;
revoke all on horsegpt.result_consents from public, anon, authenticated;
grant select on horsegpt.result_consents to authenticated;
grant all on horsegpt.result_consents to service_role;
create policy result_consents_read on horsegpt.result_consents for select to authenticated
  using (member_id = (select auth.uid()) or horsegpt.is_admin());

create function horsegpt.give_result_consent(p_result uuid) returns void
  language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from horsegpt.results r where r.id = p_result and r.rider_profile_id is not null
                 and horsegpt.owns_profile(r.rider_profile_id)) then
    raise exception 'Only the claimed rider can turn on their own run' using errcode = '42501';
  end if;
  insert into horsegpt.result_consents (result_id) values (p_result) on conflict (result_id) do nothing;
  update horsegpt.results set rider_opt_in = true where id = p_result and not rider_opt_in;
  perform horsegpt.audit_write('results.rider_opt_in', 'result', p_result::text, null, jsonb_build_object('opt_in', true), null);
end $$;
alter function horsegpt.give_result_consent(uuid) owner to postgres;
revoke all on function horsegpt.give_result_consent(uuid) from public, anon;
grant execute on function horsegpt.give_result_consent(uuid) to authenticated, service_role;

create table horsegpt.result_alerts_sent (
  event_id uuid not null references horsegpt.events (id) on delete cascade,
  member_id uuid not null,
  kind text not null check (kind ~ '^[a-z_]{2,40}$'),
  sent_at timestamptz not null default now(),
  primary key (event_id, member_id, kind)
);
alter table horsegpt.result_alerts_sent owner to postgres;
alter table horsegpt.result_alerts_sent enable row level security;
alter table horsegpt.result_alerts_sent force row level security;
revoke all on horsegpt.result_alerts_sent from public, anon, authenticated;
grant all on horsegpt.result_alerts_sent to service_role;

-- 5. Entry fees (RS-C7): every fee its own line; net is worked out on read, never stored. Only me by default; the
--    member can share a line (Members or Public).
create table horsegpt.entry_fees (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null default auth.uid(),
  event_id uuid references horsegpt.events (id) on delete set null,
  event_name text not null check (char_length(btrim(event_name)) between 2 and 160),
  paid_on date not null,
  amount_cents bigint not null check (amount_cents between 0 and 100000000),
  what text check (what is null or char_length(what) <= 120),
  audience text not null default horsegpt.result_audience_default('entry_fees') check (audience in ('public', 'members', 'owner')),
  client_uuid uuid unique,
  created_at timestamptz not null default now()
);
create index entry_fees_member on horsegpt.entry_fees (member_id, paid_on);
alter table horsegpt.entry_fees owner to postgres;
alter table horsegpt.entry_fees enable row level security;
alter table horsegpt.entry_fees force row level security;
revoke all on horsegpt.entry_fees from public, anon, authenticated;
grant select, insert, update, delete on horsegpt.entry_fees to authenticated;
grant all on horsegpt.entry_fees to service_role;
create policy entry_fees_own on horsegpt.entry_fees for all to authenticated
  using (member_id = (select auth.uid())) with check (member_id = (select auth.uid()) and horsegpt.is_member());
create policy entry_fees_shared on horsegpt.entry_fees for select to authenticated
  using (audience in ('public', 'members') and horsegpt.is_member() and not horsegpt.blocked_by_me(member_id));

-- 6. Correction requests (RS-C20) with each association's window as data (results_lists 'correction_windows').
insert into horsegpt.results_lists (list_key, item_key, label, extra, sort) values
  ('correction_windows', 'nrha', 'NRHA: within 8 weeks of the show', '{"days": 56}', 10),
  ('correction_windows', 'late_year', 'Late in the year: within 2 weeks', '{"days": 14}', 20),
  ('correction_windows', 'other', 'Other associations: ask as soon as you can', '{"days": 30}', 90);

create table horsegpt.result_corrections (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null default auth.uid(),
  source text not null check (source ~ '^[a-z0-9_]{2,40}$'),
  ref text not null check (char_length(ref) between 1 and 200),
  association text not null check (association ~ '^[a-z0-9_]{2,40}$'),
  what text not null check (char_length(btrim(what)) between 5 and 1000),
  evidence_url text check (evidence_url is null or (char_length(evidence_url) between 12 and 608 and evidence_url ~ '^https://[^ ]+$')),
  status text not null default 'open' check (status in ('open', 'sent', 'fixed', 'declined')),
  deadline date,
  client_uuid uuid unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table horsegpt.result_corrections owner to postgres;
alter table horsegpt.result_corrections enable row level security;
alter table horsegpt.result_corrections force row level security;
revoke all on horsegpt.result_corrections from public, anon, authenticated;
grant select on horsegpt.result_corrections to authenticated;
grant all on horsegpt.result_corrections to service_role;
create policy result_corrections_read on horsegpt.result_corrections for select to authenticated
  using (member_id = (select auth.uid()) or horsegpt.is_admin());

create function horsegpt.request_correction(p_source text, p_ref text, p_association text, p_what text, p_evidence text,
                                            p_event_date date, p_client uuid) returns uuid
  language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_days int;
begin
  if not horsegpt.is_member() then raise exception 'Sign in to ask for a correction' using errcode = '42501'; end if;
  if not horsegpt.results_switch_on('results_corrections') then raise exception 'HG_OFF: corrections are paused' using errcode = '22023'; end if;
  select id into v_id from horsegpt.result_corrections where client_uuid = p_client and member_id = (select auth.uid());
  if found then return v_id; end if;
  select (l.extra ->> 'days')::int into v_days from horsegpt.results_lists l
   where l.list_key = 'correction_windows' and l.item_key = p_association and l.enabled;
  if v_days is null then
    select (l.extra ->> 'days')::int into v_days from horsegpt.results_lists l where l.list_key = 'correction_windows' and l.item_key = 'other';
  end if;
  insert into horsegpt.result_corrections (source, ref, association, what, evidence_url, deadline, client_uuid)
  values (p_source, left(p_ref, 200), p_association, left(btrim(p_what), 1000), p_evidence,
          case when p_event_date is not null and v_days is not null then p_event_date + v_days end, p_client)
  returning id into v_id;
  return v_id;
end $$;
alter function horsegpt.request_correction(text, text, text, text, text, date, uuid) owner to postgres;
revoke all on function horsegpt.request_correction(text, text, text, text, text, date, uuid) from public, anon;
grant execute on function horsegpt.request_correction(text, text, text, text, text, date, uuid) to authenticated, service_role;

create function horsegpt.admin_set_correction(p_id uuid, p_status text, p_reason text) returns void
  language plpgsql security definer set search_path = '' as $$
declare v_before text;
begin
  if not horsegpt.is_admin() then raise exception 'Only an admin can change this' using errcode = '42501'; end if;
  select status into v_before from horsegpt.result_corrections where id = p_id for update;
  if not found then raise exception 'HG_NOT_FOUND: no such request' using errcode = '22023'; end if;
  update horsegpt.result_corrections set status = p_status, updated_at = now() where id = p_id;
  perform horsegpt.audit_write('results.correction', 'result_correction', p_id::text, jsonb_build_object('status', v_before),
                               jsonb_build_object('status', p_status), p_reason);
end $$;
alter function horsegpt.admin_set_correction(uuid, text, text) owner to postgres;
revoke all on function horsegpt.admin_set_correction(uuid, text, text) from public, anon;
grant execute on function horsegpt.admin_set_correction(uuid, text, text) to authenticated, service_role;
