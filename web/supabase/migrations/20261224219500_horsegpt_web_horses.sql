-- A horse the AI reads about on the web, and that we don't hold, becomes a horse record nobody has claimed yet.
-- The record is made from facts already saved with their page. One page has to give enough hard facts (foaling year, sire, dam, registration number).
-- A name alone never makes a horse and never joins two horses. Two pages that disagree on a hard fact may mean two horses: nothing is made.
-- Additive: one new function, one Admin setting. A horse read on the web may stand without an owner until it's claimed; every other horse still needs one. No saved row changes.
-- Undo: supabase/undo/UNDO_20261224219500_horsegpt_web_horses.sql
insert into horsegpt.system_settings (key, value, is_public, owner_only, description, value_kind, min_value, max_value, max_length, nullable, label, category, unit) values
  ('web_horse_min_facts', '2'::jsonb, false, false, 'How many hard facts (foaling year, sire, dam, registration number) one web page must give before a horse the AI finds there becomes a new horse record. 0 turns this off.', 'integer', 0, 4, null, false, 'Facts needed for a new horse from the web', 'AI', 'facts')
on conflict (key) do nothing;
insert into horsegpt.setting_definitions (key, app_id, category, value_type, bounds_json, unit, label, help_text, risk_level)
select s.key, 'chat-ai', s.category, s.value_kind, jsonb_build_object('min', s.min_value, 'max', s.max_value), s.unit, s.label, s.description, 'low'
  from horsegpt.system_settings s where s.key = 'web_horse_min_facts'
on conflict (key) do nothing;

alter table horsegpt.animals alter column owner_id drop not null;
alter table horsegpt.animals add constraint animals_owner_or_web check (owner_id is not null or (external_source = 'web' and claim_status <> 'claimed' and source_url is not null));
-- The source is a link members tap, so it must be a web page. Members may read it, to see where a record came from.
alter table horsegpt.animals add constraint animals_source_url_page check (source_url is null or source_url ~ '^https?://[^ ]+$');
grant select (source_url, fetched_at) on horsegpt.animals to authenticated;

-- A horse nobody owns yet has no owner tie. Claiming it later adds the tie.
create or replace function horsegpt.animals_add_owner_tie()
returns trigger language plpgsql security definer set search_path to '' as $function$
begin
  if new.owner_id is null then return new; end if;
  insert into horsegpt.animal_ties (animal_id, party_user_id, role, permission, status, start_date, source, created_by, responded_at)
  values (new.id, new.owner_id, 'owner', 'manage', 'active', current_date, 'user', new.owner_id, now());
  return new;
end $function$;

-- The rule for who sees a horse checks its owner against the member's blocks, so a horse without one needs its own rule.
create policy animals_select_unowned on horsegpt.animals for select to authenticated using (
  owner_id is null and visibility = 'members' and hidden_at is null and (select horsegpt.is_member()));

CREATE OR REPLACE FUNCTION horsegpt.report_item(p_kind text, p_id uuid, p_reason text, p_note text DEFAULT NULL::text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_me uuid := (select auth.uid()); v_owner uuid; v_report uuid; r record;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  if not horsegpt.is_admin() and (
       select count(*) from horsegpt.reports x
       where x.reporter = v_me and x.created_at > now() - interval '1 day') >= 10 then
    raise exception 'HG_REPORT_LIMIT: 10 reports a day; try again tomorrow' using errcode = '54000';
  end if;
  if p_reason is null or p_reason not in ('spam', 'fake', 'harassment', 'animal_welfare', 'minor', 'inappropriate', 'other') then
    raise exception 'HG_BAD_REASON: pick a reason' using errcode = '22023';
  end if;
  if p_kind = 'profile' then
    select p.owner_id into v_owner from horsegpt.profiles p where p.id = p_id and p.visibility <> 'private';
  elsif p_kind = 'animal' then
    select a.owner_id into v_owner from horsegpt.animals a where a.id = p_id and a.visibility = 'members';
  elsif p_kind = 'member' then
    select a.user_id into v_owner from horsegpt.accounts a where a.user_id = p_id;
  elsif p_kind = 'post' then
    select p.author into v_owner from horsegpt.posts p
    where p.id = p_id and horsegpt.post_visible(p.author, p.audience, p.team_profile_id, p.hidden_at);
  elsif p_kind = 'comment' then
    select c.author into v_owner from horsegpt.post_comments c where c.id = p_id and horsegpt.can_see_post(c.post_id);
  elsif p_kind = 'message' then
    select horsegpt.user_of_link(d.sender_link) into v_owner from horsegpt_lockbox.dm_messages d
    where d.id = p_id and exists (select 1 from horsegpt_lockbox.dm_members m
                                  where m.thread_id = d.thread_id and m.link_id = horsegpt_lockbox.my_link());
  elsif p_kind = 'group' then
    select g.owner_id into v_owner from horsegpt.groups g where g.id = p_id and horsegpt.group_visible(g.id);
  elsif p_kind = 'group_post' then
    select p.author into v_owner from horsegpt.group_posts p where p.id = p_id and horsegpt.in_group(p.group_id);
  elsif p_kind = 'group_message' then
    select horsegpt.user_of_link(d.sender_link) into v_owner from horsegpt_lockbox.group_messages d
    where d.id = p_id and horsegpt.in_group(d.group_id);
  elsif p_kind = 'meet_profile' then
    select mp.user_id into v_owner from horsegpt.meet_profiles mp where mp.user_id = p_id and horsegpt.meet_visible(mp.user_id);
  elsif p_kind = 'barn_announcement' then
    select b.sender_id into v_owner from horsegpt.barn_announcements b
    where b.id = p_id and horsegpt.barn_announcement_for_me(b.barn_id, b.audience, b.sender_id);
  else
    raise exception 'HG_BAD_KIND: unknown thing to report' using errcode = '22023';
  end if;
  -- A horse read on the web has no owner yet; members can still say its record is wrong.
  if v_owner is null and not (p_kind = 'animal' and exists (
       select 1 from horsegpt.animals a where a.id = p_id and a.visibility = 'members' and a.owner_id is null)) then
    raise exception 'HG_NOT_FOUND: nothing to report' using errcode = '22023';
  end if;
  if v_owner = v_me then raise exception 'HG_OWN_ITEM: you cannot report yourself' using errcode = '22023'; end if;
  insert into horsegpt.reports (reporter, target_kind, target_id, target_owner, reason, note)
  values (v_me, p_kind, p_id, v_owner, p_reason, nullif(left(btrim(coalesce(p_note, '')), 1000), ''))
  on conflict (reporter, target_kind, target_id) where status = 'open' do nothing
  returning id into v_report;
  -- urgent reasons alert every admin at once (pick for SOC-19)
  if v_report is not null and p_reason in ('minor', 'animal_welfare') then
    for r in select ad.user_id from horsegpt.admins ad loop
      perform horsegpt.notify(r.user_id, 'safety', 'urgent_report',
        case p_reason when 'minor' then 'Urgent report: a minor may be at risk' else 'Urgent report: animal welfare' end,
        null, '/admin/reports', null, 'report', v_report);
    end loop;
  end if;
  return 'ok';
end $function$;

-- Answers: made, joined (our own record from the web, now with more facts), held (we have a horse by that name), unsure (pages disagree), thin (too few facts), off.
create or replace function horsegpt.svc_web_horse_save(p_name text)
returns text language plpgsql security definer set search_path to '' as $function$
declare
  v_key text := horsegpt.wiki_subject_key(p_name); v_min integer := coalesce(horsegpt.setting_int('web_horse_min_facts'), 0);
  v_name text; v_page uuid; v_horse uuid; v_seen integer; v jsonb; v_rows jsonb;
begin
  if (select auth.uid()) is not null then raise exception 'Server only' using errcode = '42501'; end if;
  if v_min = 0 then return 'off'; end if;
  perform pg_advisory_xact_lock(hashtextextended('web_horse:' || v_key, 0));
  select coalesce(jsonb_agg(jsonb_build_object('page', s.source_id, 'part', f.part, 'value', f.value, 'said', k.subject_ref)), '[]') into v_rows
    from horsegpt.known_facts k
    join horsegpt.known_fact_sources s on s.fact_id = k.id
    cross join lateral (
      select case when k.field in ('foaled', 'foal_year', 'birth_year', 'year_of_birth', 'date_of_birth') then 'foaled'
                  when k.field in ('registration', 'registration_number', 'registered_number') then 'registration'
                  when k.field in ('sire', 'dam', 'sex', 'color', 'breed') then k.field end as part) p
    cross join lateral (
      select p.part, case p.part
        when 'foaled' then (regexp_match(k.value, '\m((?:18|19|20)[0-9]{2})\M'))[1]
        when 'registration' then nullif(regexp_replace(k.value, '[^A-Za-z0-9]', '', 'g'), '')
        when 'sex' then (regexp_match(lower(k.value), '\m(mare|stallion|gelding|filly|colt)\M'))[1]
        when 'color' then lower(left(btrim(k.value), 40))
        when 'breed' then left(btrim(k.value), 60)
        else nullif(left(btrim(regexp_replace(k.value, '\s*(\(.*|\mSI\s*[0-9]+.*)$', '')), 120), '') end as value) f
   where lower(k.subject_ref) = v_key and k.subject_kind = 'horse' and k.created_via = 'research' and k.status in ('official', 'disputed', 'corrected', 'upheld', 'final')
     and f.part is not null and f.value is not null
     and horsegpt.known_fact_showable(k.status, k.subject_kind, k.subject_ref, k.animal_id, k.event_id, k.rider_profile_id);

  select t.page, count(distinct t.part), min(t.said) into v_page, v_seen, v_name from jsonb_to_recordset(v_rows) as t(page uuid, part text, value text, said text)
   where t.part in ('foaled', 'sire', 'dam', 'registration') group by t.page order by count(distinct t.part) desc, t.page limit 1;
  if coalesce(v_seen, 0) < v_min then return 'thin'; end if;
  if exists (select 1 from jsonb_to_recordset(v_rows) as t(page uuid, part text, value text, said text) where t.part in ('foaled', 'sire', 'dam', 'registration')
              group by t.part having count(distinct lower(regexp_replace(t.value, '[^A-Za-z0-9]', '', 'g'))) > 1) then return 'unsure'; end if;

  select a.id into v_horse from horsegpt.animals a where lower(a.name) = v_key and a.external_source = 'web' and a.hidden_at is null order by a.created_at limit 1;
  if v_horse is null and (exists (select 1 from horsegpt.animals a where lower(btrim(a.name)) = v_key)
     or exists (select 1 from horsegpt.known_facts k where lower(k.subject_ref) = v_key and k.subject_kind = 'horse' and k.created_via = 'producer' and k.status <> 'retired'))
    then return 'held'; end if;

  if v_horse is null then
    select jsonb_object_agg(t.part, t.value) into v from (select distinct on (part) part, value from jsonb_to_recordset(v_rows) as t(page uuid, part text, value text, said text) where page = v_page order by part, value) t;
    insert into horsegpt.animals (owner_id, name, breed, sex, color, foal_year, sire, dam, claim_status, external_source, source_url, fetched_at)
    select null, left(v_name, 120), v ->> 'breed', v ->> 'sex', v ->> 'color',
           case when (v ->> 'foaled')::integer >= 1950 then (v ->> 'foaled')::integer end, v ->> 'sire', v ->> 'dam', 'unclaimed', 'web', w.url_canonical, w.last_checked_at
      from horsegpt.web_sources w where w.id = v_page
    returning id into v_horse;
    update horsegpt.known_facts k set animal_id = v_horse where lower(k.subject_ref) = v_key and k.subject_kind = 'horse' and k.created_via = 'research' and k.animal_id is null;
    return 'made';
  end if;
  update horsegpt.known_facts k set animal_id = v_horse where lower(k.subject_ref) = v_key and k.subject_kind = 'horse' and k.created_via = 'research' and k.animal_id is null;
  return 'joined';
end $function$;
revoke all on function horsegpt.svc_web_horse_save(text) from public, anon, authenticated;
grant execute on function horsegpt.svc_web_horse_save(text) to service_role;
