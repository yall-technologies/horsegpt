-- Undo 20261219110700 (Corral W18). Puts back the earlier apply_day_one_follows (baseline) and removes what the file
-- added. Follows already made stay (members can unfollow); circles go with their table.
begin;
CREATE OR REPLACE FUNCTION "horsegpt"."apply_day_one_follows"() RETURNS integer
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
declare v_me uuid := (select auth.uid()); v_n int := 0; v_k int;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  insert into horsegpt.follows (follower, target_kind, target_id, source)
  select v_me, 'member', c.user_id, 'day_one'
  from (select distinct mc.user_id from horsegpt.my_connections(200) mc where not horsegpt.is_minor_account(mc.user_id) limit 20) c
  on conflict do nothing;
  get diagnostics v_k = row_count; v_n := v_n + v_k;
  insert into horsegpt.follows (follower, target_kind, target_id, source)
  select v_me, 'profile', p.id, 'day_one'
  from horsegpt.accounts me
  join horsegpt.follows f on f.follower = me.invited_by and f.target_kind = 'profile' and not f.is_private
  join horsegpt.profiles p on p.id = f.target_id and p.kind::text in ('business', 'farm', 'producer', 'organization')
       and p.visibility = 'members' and p.hidden_at is null and not p.is_minor
  where me.user_id = v_me and not horsegpt.blocked_either(p.owner_id)
  limit 10
  on conflict do nothing;
  get diagnostics v_k = row_count; v_n := v_n + v_k;
  return v_n;
end $$;


ALTER FUNCTION "horsegpt"."apply_day_one_follows"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "horsegpt"."approve_claim_internal"("p_claim" "uuid", "p_verify" boolean, "p_by" "uuid", "p_note" "text") RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
declare c horsegpt.page_claims%rowtype;
begin
  select * into c from horsegpt.page_claims where id = p_claim for update;
  if not found or c.status <> 'pending' then
    raise exception 'HG_NOT_OPEN: this claim is already decided' using errcode = '22023';
  end if;
  update horsegpt.page_claims set status = 'approved', decided_by = p_by, decided_at = now(),
         decision_note = nullif(left(btrim(coalesce(p_note, '')), 500), '') where id = p_claim;
  update horsegpt.page_claims set status = 'rejected', decided_by = p_by, decided_at = now(),
         decision_note = 'Another claim on this page was approved'
   where page_id = c.page_id and status = 'pending';
  perform set_config('horsegpt.allow_page_admin', 'on', true);
  perform set_config('horsegpt.change_reason', 'claim approved', true);
  update horsegpt.profiles
     set owner_id = c.claimant,
         claim_status = case when p_verify then 'verified' else 'claimed' end,
         verified_at = case when p_verify then now() else verified_at end,
         verified_by = case when p_verify then p_by else verified_by end,
         photo_path = case when photo_path like c.claimant::text || '/%' then photo_path end
   where id = c.page_id;
  perform set_config('horsegpt.change_reason', '', true);
  perform set_config('horsegpt.allow_page_admin', 'off', true);
  perform horsegpt.notify(c.claimant, 'account', 'claim_approved', 'Your page claim was approved', null,
                          null, p_by, 'profile', c.page_id);
end $$;


ALTER FUNCTION "horsegpt"."approve_claim_internal"("p_claim" "uuid", "p_verify" boolean, "p_by" "uuid", "p_note" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "horsegpt"."area_helper_context"("p_area" "text", "p_animal" "uuid" DEFAULT NULL::"uuid", "p_session" "text" DEFAULT NULL::"text") RETURNS "jsonb"
    LANGUAGE "plpgsql" STABLE
    SET "search_path" TO ''
    AS $$
declare ma horsegpt.management_areas%rowtype; v_animals uuid[]; v_extra jsonb := '{}'::jsonb; v jsonb;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  select * into ma from horsegpt.management_areas m where m.code = p_area;
  if not found then raise exception 'HG_BAD_AREA: unknown area' using errcode = '22023'; end if;
  if p_animal is not null then
    if not horsegpt.can_see_horse(p_animal, p_area) then
      raise exception 'HG_NO_ACCESS: you cannot see this horse''s % records', ma.name using errcode = '42501';
    end if;
    v_animals := array[p_animal];
  end if;

  if p_area = 'health' then
    v_extra := jsonb_build_object('active_medications', coalesce((select jsonb_agg(jsonb_build_object(
        'drug', m.drug, 'dose', m.dose, 'unit', m.dose_unit, 'every_hours', m.every_hours, 'starts_at', m.starts_at,
        'ends_on', m.ends_on, 'animal_id', m.animal_id))
      from horsegpt.medication_plans m
      where (p_animal is null or m.animal_id = p_animal) and (m.ends_on is null or m.ends_on >= current_date)), '[]'::jsonb));
  elsif p_area = 'feed' then
    v_extra := jsonb_build_object(
      'feed_plans', coalesce((select jsonb_agg(jsonb_build_object('animal_id', fp.animal_id, 'feeding_time', fp.feeding_time,
          'items', (select coalesce(jsonb_agg(jsonb_build_object('kind', fi.kind, 'product', fi.product, 'amount', fi.amount, 'unit', fi.unit)), '[]'::jsonb)
                    from horsegpt.feed_items fi where fi.plan_id = fp.id and (fi.stops_on is null or fi.stops_on >= current_date))))
        from horsegpt.feed_plans fp where p_animal is null or fp.animal_id = p_animal), '[]'::jsonb),
      'low_stock', coalesce((select jsonb_agg(jsonb_build_object('name', l.name, 'days_left', l.days_left)) from horsegpt.inventory_low() l), '[]'::jsonb));
  elsif p_area = 'training' then
    v_extra := jsonb_build_object('recent_sessions', coalesce((select jsonb_agg(x) from (
        select l.on_date, l.kind, l.minutes, l.what, l.how_it_went, l.run_time_ms, l.animal_id from horsegpt.training_logs l
        where p_animal is null or l.animal_id = p_animal order by l.on_date desc limit 10) x), '[]'::jsonb));
  elsif p_area = 'travel' then
    v_extra := jsonb_build_object('upcoming_trips', coalesce((select jsonb_agg(x) from (
        select t.title, t.leave_on, t.return_on, t.to_states, t.animal_ids from horsegpt.trips t
        where t.leave_on >= current_date and (p_animal is null or p_animal = any (t.animal_ids)) order by t.leave_on limit 5) x), '[]'::jsonb));
  elsif p_area = 'money' then
    v_extra := jsonb_build_object('last_30_days_cents', (select coalesce(sum(e.amount_cents), 0) from horsegpt.expenses e
        where e.spent_on >= current_date - 30 and (p_animal is null or e.animal_id = p_animal)),
      'unpaid_invoices', (select count(*) from horsegpt.client_invoices i where i.status in ('sent', 'overdue')));
  elsif p_area = 'providers' then
    v_extra := jsonb_build_object('pros', coalesce((select jsonb_agg(jsonb_build_object('kind', p.kind, 'name', p.name,
        'books_by', p.books_by)) from horsegpt.providers p
        where p_animal is null or exists (select 1 from horsegpt.provider_horses ph where ph.provider_id = p.id and ph.animal_id = p_animal)), '[]'::jsonb));
  elsif p_area = 'barn' then
    v_extra := jsonb_build_object('places', coalesce((select jsonb_agg(jsonb_build_object('kind', bp.kind, 'name', bp.name))
        from horsegpt.barn_places bp), '[]'::jsonb),
      'turnout_groups', coalesce((select jsonb_agg(jsonb_build_object('name', tg.name, 'days', tg.days, 'animal_ids', tg.animal_ids))
        from horsegpt.turnout_groups tg), '[]'::jsonb));
  elsif p_area = 'lessons' then
    v_extra := jsonb_build_object('upcoming_bookings', coalesce((select jsonb_agg(x) from (
        select b.kind, b.starts_at, b.status from horsegpt.bookings b where b.starts_at >= now() and b.status <> 'cancelled'
        order by b.starts_at limit 10) x), '[]'::jsonb));
  elsif p_area = 'clients' then
    v_extra := jsonb_build_object('contracts', coalesce((select jsonb_agg(jsonb_build_object('kind', c.kind, 'status', c.status,
        'renews_on', c.renews_on)) from horsegpt.client_contracts c where p_animal is null or c.animal_id = p_animal), '[]'::jsonb));
  elsif p_area = 'sales' then
    v_extra := jsonb_build_object('leads_by_status', coalesce((select jsonb_object_agg(s.status, s.n) from (
        select l.status, count(*) n from horsegpt.sales_leads l where p_animal is null or l.animal_id = p_animal group by l.status) s), '{}'::jsonb));
  end if;

  v := jsonb_build_object(
    'area', jsonb_build_object('code', ma.code, 'name', ma.name, 'what_it_covers', ma.what_it_covers,
                               'sensitivity', ma.sensitivity, 'calendar_items', to_jsonb(ma.calendar_items)),
    'helper', (select jsonb_build_object('name', h.helper_name, 'prompt_key', h.prompt_key, 'prompt_text', h.prompt_text,
                                         'sample_question', h.sample_question, 'version', h.version)
               from horsegpt.area_helpers h where h.area_code = p_area and h.active),
    'questions', coalesce((select jsonb_agg(jsonb_build_object('key', r.question_key, 'text', r.question_text, 'chips', r.chips,
                                                               'ask_when', r.ask_when) order by r.sort)
                           from horsegpt.helper_rules r where r.area_code = p_area and r.active), '[]'::jsonb),
    'horse', (select jsonb_build_object('id', a.id, 'name', a.name, 'call_name', a.barn_name, 'breed', a.breed, 'sex', a.sex,
                                        'color', a.color, 'foal_year', a.foal_year, 'sire', a.sire, 'dam', a.dam,
                                        'registry_ref', a.registry_ref)
              from horsegpt.animals a where a.id = p_animal),
    'recent_records', coalesce((select jsonb_agg(x) from (
        select r.id, r.animal_id, r.kind, r.occurred_on, r.title, r.details, r.next_due_on, r.expires_on
        from horsegpt.care_records r
        where r.area_code = p_area and (p_animal is null or r.animal_id = p_animal)
        order by r.occurred_on desc, r.created_at desc limit 15) x), '[]'::jsonb),
    'upcoming', coalesce((select jsonb_agg(x) from (
        select c.event_id, c.occurs_at, c.title, c.animal_id, c.animal_name, c.repeat_freq
        from horsegpt.calendar_range(now(), now() + interval '60 days', null, v_animals, array[p_area]) c
        where c.status = 'open' limit 15) x), '[]'::jsonb),
    'overdue', (select count(*) from horsegpt.calendar_range(now() - interval '30 days', now(), null, v_animals, array[p_area]) c
                where c.status = 'open' and c.repeat_freq not in ('hourly', 'daily')),
    'answered_keys', coalesce((select jsonb_agg(distinct q.question_key) from horsegpt.care_helper_asks q
        where q.user_id = (select auth.uid()) and q.area_code = p_area and q.status = 'answered'
          and (p_animal is null or q.animal_id = p_animal)), '[]'::jsonb),
    'skipped_this_session', coalesce((select jsonb_agg(distinct q.question_key) from horsegpt.care_helper_asks q
        where q.user_id = (select auth.uid()) and q.area_code = p_area and q.status = 'skipped'
          and (p_session is null or q.skipped_session = p_session)), '[]'::jsonb),
    'extra', v_extra);
  return v;
end $$;


ALTER FUNCTION "horsegpt"."area_helper_context"("p_area" "text", "p_animal" "uuid", "p_session" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "horsegpt"."area_suggestion_list"("p_area" "text") RETURNS TABLE("id" "uuid", "body" "text", "author_name" "text", "mine" boolean, "score" integer, "my_vote" integer, "created_at" timestamp with time zone)
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
  select s.id, s.body, horsegpt.display_name(s.author_id), s.author_id = (select auth.uid()),
         coalesce((select sum(v.value)::int from horsegpt.area_suggestion_votes v where v.suggestion_id = s.id), 0),
         coalesce((select v.value::int from horsegpt.area_suggestion_votes v where v.suggestion_id = s.id and v.voter_id = (select auth.uid())), 0),
         s.created_at
  from horsegpt.area_suggestions s
  where horsegpt.is_member() and s.area = p_area and not horsegpt.blocked_either(s.author_id)
  order by 5 desc, s.created_at desc
  limit 100;
$$;
drop trigger if exists program_enrollments_circle on horsegpt.program_enrollments;
drop function if exists horsegpt.circle_join_for_enrollment();
drop function if exists horsegpt.circle_people(text, uuid, integer);
drop function if exists horsegpt.my_circles();
drop table if exists horsegpt.program_circles;
drop trigger if exists accounts_social_day_one on horsegpt.accounts;
drop function if exists horsegpt.social_day_one_on_setup();
drop function if exists horsegpt.day_one_follows_for(uuid);
drop function if exists horsegpt.social_switch_on(text);
drop function if exists horsegpt.admin_set_official_page(uuid, boolean, text);
drop table if exists horsegpt.social_official_pages;
commit;
