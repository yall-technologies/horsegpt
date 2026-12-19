-- HorseGPT: members add results for sports we hold no published results for (2026-12-16).
-- Five sports have no results in the results database (equine_db.results): vaulting, Arabian racing,
-- mule and other racing, mounted shooting, working equitation. Their associations either ban collection
-- (USEF, CMSA) or publish nothing we can read. Members who were there can add them, inside the community
-- records rules (trust levels T1-T5, review, dispute, one appeal, nothing deleted):
--   * Every row must cite where it comes from: a link (trust 4, community + proof) or a written citation
--     such as "printed program, page 4" (trust 5, unproven).
--   * A member's row is PENDING and never counts as verified until a HorseGPT admin reviews it. No auto-approve.
--   * The reviewer can't be the member who added it (recusal).
--   * Any member can dispute an approved row with a reason (and proof link); it goes back to the review queue.
--   * The member who added a rejected row can appeal once within 10 days.
--   * Every step is written to an append-only log. Rows are never deleted.
-- UNDO:
--   drop function if exists horsegpt.sport_result_submit(text, text, date, text, text, integer, text, text, text, text, numeric, text, text);
--   drop function if exists horsegpt.sport_result_dispute(uuid, text, text);
--   drop function if exists horsegpt.sport_result_appeal(uuid, text);
--   drop function if exists horsegpt.admin_sport_result_decide(uuid, text, text);
--   drop function if exists horsegpt.sport_result_counts();
--   drop table if exists horsegpt.sport_result_upload_log, horsegpt.sport_result_uploads;
--   drop function if exists horsegpt.sport_result_log_no_change();

create table horsegpt.sport_result_uploads (
  id uuid primary key default gen_random_uuid(),
  discipline_id text not null check (discipline_id in ('vaulting', 'racing_arabian', 'racing_other', 'mounted_shooting', 'working_equitation')),
  event_name text not null check (char_length(event_name) between 2 and 200),
  event_date date not null check (event_date between date '1900-01-01' and current_date + 1),
  location text check (location is null or char_length(location) <= 160),
  class_name text check (class_name is null or char_length(class_name) <= 160),
  place integer check (place is null or place between 1 and 9999),
  horse_name text not null check (char_length(horse_name) between 1 and 120),
  rider_name text check (rider_name is null or char_length(rider_name) <= 120),
  extra_person text check (extra_person is null or char_length(extra_person) <= 120), -- lunger (vaulting), driver, trainer
  score_text text check (score_text is null or char_length(score_text) <= 40),       -- score, time or penalties as printed
  money numeric(12, 2) check (money is null or money between 0 and 10000000),
  source_url text check (source_url is null or (source_url ~ '^https?://[^ ]{4,}$' and char_length(source_url) <= 600)),
  source_note text check (source_note is null or char_length(source_note) <= 500),
  trust_level smallint not null check (trust_level in (4, 5)),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'disputed')),
  submitted_by uuid not null references auth.users (id) on delete cascade,
  reviewed_by uuid references auth.users (id) on delete set null,
  reviewed_at timestamptz,
  review_note text check (review_note is null or char_length(review_note) <= 500),
  appealed_at timestamptz,
  created_at timestamptz not null default now(),
  -- a row must say where it comes from
  check (source_url is not null or char_length(btrim(coalesce(source_note, ''))) >= 5)
);
create index sport_result_uploads_queue_idx on horsegpt.sport_result_uploads (status, created_at) where status in ('pending', 'disputed');
create index sport_result_uploads_disc_idx on horsegpt.sport_result_uploads (discipline_id, status, event_date desc);
create index sport_result_uploads_by_idx on horsegpt.sport_result_uploads (submitted_by, created_at desc);
create index sport_result_uploads_reviewed_by_idx on horsegpt.sport_result_uploads (reviewed_by);

create table horsegpt.sport_result_upload_log (
  id bigint generated always as identity primary key,
  upload_id uuid not null references horsegpt.sport_result_uploads (id) on delete cascade,
  actor uuid references auth.users (id) on delete set null,
  action text not null check (action in ('submitted', 'approved', 'rejected', 'disputed', 'appealed')),
  note text check (note is null or char_length(note) <= 1000),
  evidence_url text check (evidence_url is null or char_length(evidence_url) <= 600),
  created_at timestamptz not null default now()
);
create index sport_result_upload_log_upload_idx on horsegpt.sport_result_upload_log (upload_id, created_at);
create index sport_result_upload_log_actor_idx on horsegpt.sport_result_upload_log (actor);

-- append-only log
create function horsegpt.sport_result_log_no_change() returns trigger language plpgsql set search_path = '' as $$
begin raise exception 'HG_APPEND_ONLY: the review log is never changed' using errcode = '42501'; end $$;
create trigger sport_result_upload_log_append_only before update or delete on horsegpt.sport_result_upload_log
  for each row execute function horsegpt.sport_result_log_no_change();

alter table horsegpt.sport_result_uploads enable row level security;
alter table horsegpt.sport_result_uploads force row level security;
alter table horsegpt.sport_result_upload_log enable row level security;
alter table horsegpt.sport_result_upload_log force row level security;
revoke all on horsegpt.sport_result_uploads, horsegpt.sport_result_upload_log from anon, authenticated;
grant select on horsegpt.sport_result_uploads, horsegpt.sport_result_upload_log to authenticated;
-- members see their own rows and every reviewed (approved or disputed) row; admins see all. Writes only through the functions below.
create policy sport_result_uploads_select on horsegpt.sport_result_uploads for select to authenticated
  using (submitted_by = (select auth.uid()) or status in ('approved', 'disputed') or horsegpt.is_admin());
create policy sport_result_upload_log_select on horsegpt.sport_result_upload_log for select to authenticated
  using (horsegpt.is_admin() or exists (select 1 from horsegpt.sport_result_uploads u where u.id = upload_id
           and (u.submitted_by = (select auth.uid()) or u.status in ('approved', 'disputed'))));

-- Member: add one result. Returns the new row id. 50 a day per member.
create function horsegpt.sport_result_submit(p_discipline text, p_event text, p_date date, p_location text, p_class text,
  p_place integer, p_horse text, p_rider text, p_extra_person text, p_score text, p_money numeric, p_source_url text, p_source_note text)
returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare v_me uuid := auth.uid(); v_id uuid; v_url text := nullif(btrim(coalesce(p_source_url, '')), '');
        v_note text := nullif(btrim(coalesce(p_source_note, '')), '');
begin
  if v_me is null or not exists (select 1 from horsegpt.accounts a where a.user_id = v_me and a.status = 'active') then
    raise exception 'HG_NOT_MEMBER' using errcode = '42501';
  end if;
  if v_url is null and char_length(coalesce(v_note, '')) < 5 then
    raise exception 'HG_NEED_SOURCE: say where this result comes from (a link, or the program or paper it was printed in)' using errcode = '22023';
  end if;
  if (select count(*) from horsegpt.sport_result_uploads u where u.submitted_by = v_me and u.created_at > now() - interval '1 day') >= 50 then
    raise exception 'HG_LIMIT: 50 results a day; add the rest tomorrow' using errcode = '54000';
  end if;
  if exists (select 1 from horsegpt.sport_result_uploads u where u.discipline_id = p_discipline and u.event_date = p_date
               and lower(u.event_name) = lower(btrim(p_event)) and lower(u.horse_name) = lower(btrim(p_horse))
               and coalesce(lower(u.class_name), '') = coalesce(lower(nullif(btrim(p_class), '')), '')
               and u.status <> 'rejected') then
    raise exception 'HG_DUPLICATE: this horse already has a result in this class at this event' using errcode = '23505';
  end if;
  insert into horsegpt.sport_result_uploads (discipline_id, event_name, event_date, location, class_name, place, horse_name,
    rider_name, extra_person, score_text, money, source_url, source_note, trust_level, submitted_by)
  values (p_discipline, btrim(p_event), p_date, nullif(btrim(coalesce(p_location, '')), ''), nullif(btrim(coalesce(p_class, '')), ''),
    p_place, btrim(p_horse), nullif(btrim(coalesce(p_rider, '')), ''), nullif(btrim(coalesce(p_extra_person, '')), ''),
    nullif(btrim(coalesce(p_score, '')), ''), p_money, v_url, v_note, case when v_url is not null then 4 else 5 end, v_me)
  returning id into v_id;
  insert into horsegpt.sport_result_upload_log (upload_id, actor, action, evidence_url) values (v_id, v_me, 'submitted', v_url);
  return v_id;
end $$;

-- Admin: approve or reject a pending or disputed row. The member who added it can't review it.
create function horsegpt.admin_sport_result_decide(p_id uuid, p_decision text, p_note text default null)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare v_me uuid := auth.uid(); u horsegpt.sport_result_uploads%rowtype; v_note text := nullif(left(btrim(coalesce(p_note, '')), 500), '');
begin
  if not horsegpt.is_admin() then raise exception 'HG_NOT_ADMIN' using errcode = '42501'; end if;
  if p_decision not in ('approved', 'rejected') then raise exception 'HG_BAD_DECISION' using errcode = '22023'; end if;
  select * into u from horsegpt.sport_result_uploads where id = p_id for update;
  if not found or u.status not in ('pending', 'disputed') then raise exception 'HG_NOT_OPEN: this result is already decided' using errcode = '22023'; end if;
  if u.submitted_by = v_me then raise exception 'HG_RECUSED: another admin has to review a result you added' using errcode = '42501'; end if;
  if p_decision = 'rejected' and v_note is null then raise exception 'HG_NEED_REASON: say why it is rejected' using errcode = '22023'; end if;
  update horsegpt.sport_result_uploads set status = p_decision, reviewed_by = v_me, reviewed_at = now(), review_note = v_note where id = p_id;
  insert into horsegpt.sport_result_upload_log (upload_id, actor, action, note) values (p_id, v_me, p_decision, v_note);
  perform horsegpt.notify(u.submitted_by, 'account', 'sport_result_' || p_decision,
    case when p_decision = 'approved' then 'Your result was reviewed and approved: ' else 'Your result was not approved: ' end || u.horse_name,
    v_note, '/add-results/sports', v_me, 'sport_result_upload', u.id);
end $$;

-- Member: dispute a reviewed row (not your own). Back into the review queue; the row stays visible marked Disputed.
create function horsegpt.sport_result_dispute(p_id uuid, p_reason text, p_evidence_url text default null)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare v_me uuid := auth.uid(); u horsegpt.sport_result_uploads%rowtype; v_ev text := nullif(btrim(coalesce(p_evidence_url, '')), '');
begin
  if v_me is null or not exists (select 1 from horsegpt.accounts a where a.user_id = v_me and a.status = 'active') then
    raise exception 'HG_NOT_MEMBER' using errcode = '42501';
  end if;
  if char_length(btrim(coalesce(p_reason, ''))) < 5 then raise exception 'HG_NEED_REASON: say what is wrong' using errcode = '22023'; end if;
  if v_ev is not null and v_ev !~ '^https?://[^ ]{4,}$' then raise exception 'HG_BAD_LINK' using errcode = '22023'; end if;
  select * into u from horsegpt.sport_result_uploads where id = p_id for update;
  if not found or u.status <> 'approved' then raise exception 'HG_NOT_OPEN: only reviewed results can be disputed' using errcode = '22023'; end if;
  if u.submitted_by = v_me then raise exception 'HG_OWN_ROW: you added this one' using errcode = '22023'; end if;
  update horsegpt.sport_result_uploads set status = 'disputed' where id = p_id;
  insert into horsegpt.sport_result_upload_log (upload_id, actor, action, note, evidence_url) values (p_id, v_me, 'disputed', left(btrim(p_reason), 1000), v_ev);
end $$;

-- Member: one appeal of your own rejected row, within 10 days of the decision.
create function horsegpt.sport_result_appeal(p_id uuid, p_reason text)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare v_me uuid := auth.uid(); u horsegpt.sport_result_uploads%rowtype;
begin
  select * into u from horsegpt.sport_result_uploads where id = p_id for update;
  if not found or u.submitted_by is distinct from v_me then raise exception 'HG_NOT_YOURS' using errcode = '42501'; end if;
  if u.status <> 'rejected' then raise exception 'HG_NOT_OPEN: only rejected results can be appealed' using errcode = '22023'; end if;
  if u.appealed_at is not null then raise exception 'HG_ONE_APPEAL: this result was already appealed once' using errcode = '22023'; end if;
  if u.reviewed_at < now() - interval '10 days' then raise exception 'HG_APPEAL_CLOSED: appeals close 10 days after the decision' using errcode = '22023'; end if;
  if char_length(btrim(coalesce(p_reason, ''))) < 5 then raise exception 'HG_NEED_REASON: say why it should stand' using errcode = '22023'; end if;
  update horsegpt.sport_result_uploads set status = 'pending', appealed_at = now() where id = p_id;
  insert into horsegpt.sport_result_upload_log (upload_id, actor, action, note) values (p_id, v_me, 'appealed', left(btrim(p_reason), 1000));
end $$;

-- Counts per sport: reviewed (counts), pending + disputed (do not count).
create function horsegpt.sport_result_counts()
returns table (discipline_id text, reviewed bigint, waiting bigint)
language sql stable security definer set search_path = '' as $$
  select u.discipline_id, count(*) filter (where u.status = 'approved'), count(*) filter (where u.status in ('pending', 'disputed'))
  from horsegpt.sport_result_uploads u group by u.discipline_id;
$$;

revoke all on function horsegpt.sport_result_submit(text, text, date, text, text, integer, text, text, text, text, numeric, text, text),
  horsegpt.admin_sport_result_decide(uuid, text, text), horsegpt.sport_result_dispute(uuid, text, text),
  horsegpt.sport_result_appeal(uuid, text), horsegpt.sport_result_counts(), horsegpt.sport_result_log_no_change() from public, anon;
grant execute on function horsegpt.sport_result_submit(text, text, date, text, text, integer, text, text, text, text, numeric, text, text),
  horsegpt.admin_sport_result_decide(uuid, text, text), horsegpt.sport_result_dispute(uuid, text, text),
  horsegpt.sport_result_appeal(uuid, text), horsegpt.sport_result_counts() to authenticated;
