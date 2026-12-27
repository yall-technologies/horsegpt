-- What a worker sees of their own job, the crew's part of Download my data and of a parent's view, and a barn's crew records staying with the barn when the account that typed them is deleted.
-- Undo: supabase/undo/UNDO_20261227030400_horsegpt_crewpay_worker.sql

-- Everything a member may see about their own work: offers, hours, pay, agreements, lessons and housing. Never notes, references or anybody else's pay. An under-18 without a linked parent sees the numbers, and the typed words are held back.
create function horsegpt.crew_mine()
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'offers', coalesce((select jsonb_agg(jsonb_build_object('id', o.id, 'title', o.title, 'place', coalesce((select p.name from horsegpt.profiles p where p.id = a.barn_id), horsegpt.display_name(a.created_by)), 'worker_type', o.worker_type, 'pay_by', o.pay_by, 'rate_cents', o.rate_cents,
        'hours_week', o.hours_week, 'starts_on', o.starts_on, 'housing', o.housing, 'terms', o.terms, 'status', o.status, 'sent_at', o.sent_at) order by o.sent_at desc)
      from horsegpt.crew_offers o join horsegpt.crew_applicants a on a.id = o.applicant_id where a.user_id = (select auth.uid()) and o.status <> 'draft' and horsegpt.crew_words_ok(a.user_id, o.created_by)), '[]'),
    'jobs', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'place', coalesce((select p.name from horsegpt.profiles p where p.id = c.barn_id), horsegpt.display_name(c.created_by)), 'barn_id', c.barn_id, 'name', case when horsegpt.is_minor_account(c.user_id) then coalesce(horsegpt.display_name(c.user_id), 'You') else c.name end, 'pay_by', c.pay_by, 'rate_cents', c.rate_cents, 'over', c.archived_at is not null, 'young', horsegpt.crew_young(c.id),
        'held', not horsegpt.crew_words_ok(c.user_id, c.created_by) and (exists (select 1 from horsegpt.crew_agreements g where g.crew_id = c.id and g.status <> 'draft') or exists (select 1 from horsegpt.crew_run_lines l join horsegpt.crew_runs r on r.id = l.run_id where l.crew_id = c.id and r.status <> 'draft' and coalesce(l.add_why, l.off_why) is not null)),
        'fixed', coalesce((select jsonb_agg(jsonb_build_object('id', x.id, 'was_in', x.was_in, 'was_out', x.was_out, 'now_in', x.now_in, 'now_out', x.now_out) order by x.created_at desc) from (select f.* from horsegpt.crew_told f where f.kind = 'hours' and f.user_id = c.user_id and f.barn_id = c.barn_id order by f.created_at desc limit 60) x), '[]'),
        'waiting_hours', (select coalesce(sum(round((extract(epoch from t.clock_out - t.clock_in) / 3600)::numeric, 2)), 0) from horsegpt.time_entries t where c.barn_id is not null and t.barn_id = c.barn_id and t.user_id = c.user_id and t.clock_out is not null and t.clock_in > now() - interval '62 days' and not exists (select 1 from horsegpt.money_work w where w.time_entry_id = t.id)),
        'work', coalesce((select jsonb_agg(jsonb_build_object('id', w.id, 'day', w.worked_on, 'qty', w.qty, 'cents', w.amount_cents) order by w.worked_on desc) from (select x.* from horsegpt.money_work x where x.crew_id = c.id and x.run_id is null order by x.worked_on desc limit 100) w), '[]'),
        'pay', coalesce((select jsonb_agg(y.j order by y.through_on desc) from (select r.through_on, jsonb_build_object('id', l.id, 'from', r.from_on, 'through', r.through_on, 'status', case when r.status = 'paid' and l.paid_id is null then 'taken_back' else r.status end, 'paid_on', r.paid_on, 'paid_how', r.paid_how, 'hours', l.hours, 'overtime', l.overtime_hours, 'double', l.double_hours,
            'work_cents', l.work_cents, 'extra_cents', l.extra_cents, 'add_cents', l.add_cents, 'add_why', case when horsegpt.crew_words_ok(c.user_id, r.created_by) then l.add_why end, 'off_cents', l.off_cents, 'off_why', case when horsegpt.crew_words_ok(c.user_id, r.created_by) then l.off_why end, 'total_cents', l.total_cents) j
            from horsegpt.crew_run_lines l join horsegpt.crew_runs r on r.id = l.run_id where l.crew_id = c.id and r.status <> 'draft' order by r.through_on desc limit 60) y), '[]'),
        'agreements', coalesce((select jsonb_agg(jsonb_build_object('id', g.id, 'starts_on', g.starts_on, 'ends_on', g.ends_on, 'hours_week', g.hours_week, 'lessons_week', g.lessons_week, 'lesson_cents', g.lesson_cents, 'duties', g.duties, 'gets', g.gets, 'parent_name', g.parent_name, 'status', g.status, 'agreed_on', g.agreed_on, 'agreed_name', g.agreed_name) order by g.starts_on desc)
            from horsegpt.crew_agreements g where g.crew_id = c.id and horsegpt.crew_agreement_shown(g, c.user_id)), '[]'),
        'lessons', (select coalesce(sum(case k.kind when 'earned' then k.lessons else -k.lessons end), 0) from horsegpt.crew_credits k where k.crew_id = c.id),
        'has_lessons', exists (select 1 from horsegpt.crew_credits k where k.crew_id = c.id),
        'housing', (select jsonb_build_object('name', case when not horsegpt.is_minor_account(c.user_id) then h.name end, 'from', s.from_on, 'to', s.to_on, 'charge_cents', s.charge_cents) from horsegpt.crew_stays s join horsegpt.crew_housing h on h.id = s.housing_id where s.crew_id = c.id and s.from_on <= current_date + 1 and (s.to_on is null or s.to_on >= current_date - 1) order by s.from_on desc limit 1)
      ) order by c.archived_at nulls first, c.created_at desc) from horsegpt.money_crew c where c.user_id = (select auth.uid())), '[]'))
   where horsegpt.is_member();
$$;

create function horsegpt.crew_my_data(p_me uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'crew_setup', coalesce((select jsonb_agg(to_jsonb(x) - 'created_by') from horsegpt.crew_setup x where x.created_by = p_me), '[]'),
    'crew_terms', coalesce((select jsonb_agg(to_jsonb(x) - 'created_by') from horsegpt.crew_terms x where x.created_by = p_me), '[]'),
    'crew_paper_marks', coalesce((select jsonb_agg(to_jsonb(x) - 'created_by') from horsegpt.crew_paper_marks x where x.created_by = p_me), '[]'),
    'crew_housing', coalesce((select jsonb_agg(to_jsonb(x) - 'created_by') from horsegpt.crew_housing x where x.created_by = p_me), '[]'),
    'crew_stays', coalesce((select jsonb_agg(to_jsonb(x) - 'created_by') from horsegpt.crew_stays x where x.created_by = p_me), '[]'),
    'crew_agreements', coalesce((select jsonb_agg(to_jsonb(x) - 'created_by') from horsegpt.crew_agreements x where x.created_by = p_me), '[]'),
    'crew_credits', coalesce((select jsonb_agg(to_jsonb(x) - 'created_by') from horsegpt.crew_credits x where x.created_by = p_me), '[]'),
    'crew_applicants', coalesce((select jsonb_agg(to_jsonb(x) - 'created_by') from horsegpt.crew_applicants x where x.created_by = p_me), '[]'),
    'crew_references', coalesce((select jsonb_agg(to_jsonb(x) - 'created_by') from horsegpt.crew_references x where x.created_by = p_me), '[]'),
    'crew_offers', coalesce((select jsonb_agg(to_jsonb(x) - 'created_by') from horsegpt.crew_offers x where x.created_by = p_me), '[]'),
    'crew_runs', coalesce((select jsonb_agg(to_jsonb(x) - 'created_by') from horsegpt.crew_runs x where x.created_by = p_me), '[]'),
    'crew_my_pay', coalesce((select jsonb_agg(jsonb_build_object('from', r.from_on, 'through', r.through_on, 'status', r.status, 'paid_on', r.paid_on, 'hours', l.hours, 'overtime_hours', l.overtime_hours, 'double_hours', l.double_hours, 'work_cents', l.work_cents, 'extra_cents', l.extra_cents, 'add_cents', l.add_cents, 'add_why', case when horsegpt.crew_words_ok(p_me, r.created_by) then l.add_why end, 'off_cents', l.off_cents, 'off_why', case when horsegpt.crew_words_ok(p_me, r.created_by) then l.off_why end, 'total_cents', l.total_cents))
       from horsegpt.crew_run_lines l join horsegpt.crew_runs r on r.id = l.run_id join horsegpt.money_crew c on c.id = l.crew_id where c.user_id = p_me and r.status <> 'draft'), '[]'),
    'crew_my_agreements', coalesce((select jsonb_agg(to_jsonb(g) - 'created_by' - 'crew_id') from horsegpt.crew_agreements g join horsegpt.money_crew c on c.id = g.crew_id where c.user_id = p_me and horsegpt.crew_agreement_shown(g, p_me)), '[]'),
    'crew_my_offers', coalesce((select jsonb_agg(to_jsonb(o) - 'created_by' - 'applicant_id') from horsegpt.crew_offers o join horsegpt.crew_applicants a on a.id = o.applicant_id where a.user_id = p_me and o.status <> 'draft' and horsegpt.crew_words_ok(p_me, o.created_by)), '[]'),
    'crew_told', coalesce((select jsonb_agg(to_jsonb(x) - 'created_by' - 'user_id') from horsegpt.crew_told x where x.created_by = p_me), '[]'),
    'crew_my_hours_changed', coalesce((select jsonb_agg(jsonb_build_object('at', x.created_at, 'was_in', x.was_in, 'was_out', x.was_out, 'now_in', x.now_in, 'now_out', x.now_out)) from horsegpt.crew_told x where x.kind = 'hours' and x.user_id = p_me), '[]'));
$$;

-- What a teen's jobs here put in front of them, for a linked parent: every offer, agreement and payday they can open now, and the kept copy of any words that were changed, taken back or deleted since.
create function horsegpt.crew_teen_words(p_teen uuid)
returns table (kind text, at timestamptz, ref uuid, detail text) language sql stable security definer set search_path = '' as $$
  with live as (
    select 'offer' as k, coalesce(o.sent_at, o.created_at) as at, o.id as ref, a.barn_id, a.created_by, horsegpt.crew_offer_words(o) as words, '' as more
      from horsegpt.crew_offers o join horsegpt.crew_applicants a on a.id = o.applicant_id where a.user_id = p_teen and o.status <> 'draft'
    union all
    select 'agreement', coalesce(g.sent_at, g.updated_at), g.id, c.barn_id, c.created_by, horsegpt.crew_agreement_words(g), ''
      from horsegpt.crew_agreements g join horsegpt.money_crew c on c.id = g.crew_id where c.user_id = p_teen and g.status <> 'draft'
    union all
    select 'pay', r.updated_at, r.id, c.barn_id, c.created_by, horsegpt.crew_pay_words(l, r.through_on), case when r.status = 'approved' then ' (not paid yet)' when l.paid_id is null then ' (taken back)' else '' end
      from horsegpt.crew_run_lines l join horsegpt.crew_runs r on r.id = l.run_id join horsegpt.money_crew c on c.id = l.crew_id where c.user_id = p_teen and r.status <> 'draft'),
  every as (
    select * from live
    union all
    select t.kind, t.created_at, t.ref_id, t.barn_id, t.created_by, t.words, ' (changed or taken back since)' from horsegpt.crew_told t
     where t.user_id = p_teen and t.kind <> 'hours' and not exists (select 1 from live v where v.k = t.kind and v.ref = t.ref_id and v.words = t.words))
  select 'crew_' || e.k, e.at, e.ref, coalesce((select p.name from horsegpt.profiles p where p.id = e.barn_id), horsegpt.display_name(e.created_by), 'A place they worked') || e.more || ': ' || e.words from every e;
$$;

CREATE OR REPLACE FUNCTION horsegpt.my_data_export()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_me uuid := (select auth.uid()); v_link uuid := horsegpt_lockbox.my_link();
begin
  if v_link is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  return jsonb_build_object(
    'exported_at', now(),
    'account', (select to_jsonb(a) - 'invite_id' from horsegpt.accounts a where a.user_id = v_me),
    'login_email', (select u.email from auth.users u where u.id = v_me),
    'setup_answers', coalesce((select jsonb_agg(to_jsonb(s) - 'user_id') from horsegpt.setup_answers s where s.user_id = v_me), '[]'),
    'add_later', coalesce((select jsonb_agg(to_jsonb(s) - 'user_id') from horsegpt.add_later s where s.user_id = v_me), '[]'),
    'pages', coalesce((select jsonb_agg(to_jsonb(p)) from horsegpt.profiles p where p.owner_id = v_me), '[]'),
    'horses', coalesce((select jsonb_agg(to_jsonb(an)) from horsegpt.animals an where an.owner_id = v_me), '[]'),
    'follows', coalesce((select jsonb_agg(to_jsonb(f) - 'follower') from horsegpt.follows f where f.follower = v_me), '[]'),
    'posts', coalesce((select jsonb_agg(to_jsonb(p)) from horsegpt.posts p where p.author = v_me), '[]'),
    'comments', coalesce((select jsonb_agg(to_jsonb(c)) from horsegpt.post_comments c where c.author = v_me), '[]'),
    'saved_posts', coalesce((select jsonb_agg(to_jsonb(s) - 'user_id') from horsegpt.post_saves s where s.user_id = v_me), '[]'),
    'lists', coalesce((select jsonb_agg(jsonb_build_object('name', l.name, 'people', (select jsonb_agg(horsegpt.display_name(lp.user_id)) from horsegpt.social_list_people lp where lp.list_id = l.id))) from horsegpt.social_lists l where l.owner_id = v_me), '[]'),
    'feed_choices', coalesce((select jsonb_agg(to_jsonb(c) - 'user_id') from horsegpt.feed_choices c where c.user_id = v_me), '[]'),
    'poll_votes', coalesce((select jsonb_agg(to_jsonb(v) - 'user_id') from horsegpt.post_votes v where v.user_id = v_me), '[]'),
    'posts_seen', coalesce((select jsonb_agg(to_jsonb(v) - 'user_id') from horsegpt.post_views v where v.user_id = v_me), '[]'),
    'invites_sent', coalesce((select jsonb_agg(to_jsonb(i)) from horsegpt.my_invites() i), '[]'),
    'private_notes', coalesce((select jsonb_agg(to_jsonb(n) - 'link_id') from horsegpt_lockbox.private_notes n where n.link_id = v_link), '[]'),
    'chats', coalesce((select jsonb_agg(jsonb_build_object('title', c.title, 'created_at', c.created_at,
                 'messages', (select jsonb_agg(jsonb_build_object('role', m.role, 'content', m.content, 'at', m.created_at) order by m.created_at)
                              from horsegpt_lockbox.messages m where m.conversation_id = c.id)))
               from horsegpt_lockbox.conversations c where c.link_id = v_link), '[]'),
    'messages_sent', coalesce((select jsonb_agg(jsonb_build_object('thread', d.thread_id, 'body', d.body, 'at', d.created_at))
               from horsegpt_lockbox.dm_messages d where d.sender_link = v_link), '[]'),
    'children', coalesce((select jsonb_agg(to_jsonb(ch)) from horsegpt.my_children() ch), '[]'))
  -- What Cash, My Horses, Results and the feed keep. On a shared horse: what I wrote. On my own horse: everything on it, but not what an earlier owner wrote on its tag, cards and alerts or was sent about it.
  || jsonb_build_object(
    'money_requests', coalesce((select jsonb_agg(to_jsonb(q) - 'idempotency_key' || jsonb_build_object('asked_by', horsegpt.display_name(q.asker_id), 'asked', horsegpt.display_name(q.payer_id))) from horsegpt.cash_requests q where v_me in (q.asker_id, q.payer_id)), '[]'),
    'bills_split', coalesce((select jsonb_agg(to_jsonb(x) - 'owner_id') from horsegpt.cash_splits x where x.owner_id = v_me), '[]'),
    'money_sent_and_received', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'from', horsegpt.display_name(c.from_owner_id), 'to', horsegpt.display_name(c.to_owner_id), 'kind', c.kind, 'amount_cents', c.amount_cents, 'note', c.note, 'status', c.status, 'at', c.created_at)) from horsegpt.cash_transfers c where v_me in (c.from_owner_id, c.to_owner_id)), '[]'),
    'horse_milestones', coalesce((select jsonb_agg(to_jsonb(x)) from horsegpt.horse_milestones x where (x.created_by = v_me or exists (select 1 from horsegpt.animals an where an.id = x.animal_id and an.owner_id = v_me))), '[]'),
    'horse_life', coalesce((select jsonb_agg(to_jsonb(x)) from horsegpt.horse_life x where (x.updated_by = v_me or exists (select 1 from horsegpt.animals an where an.id = x.animal_id and an.owner_id = v_me))), '[]'),
    'horse_tags', coalesce((select jsonb_agg(case when horsegpt.horse_held_by(x.animal_id, x.saved_by, 3) then to_jsonb(x) else to_jsonb(x) - array['note', 'contact_ids', 'vet_ids', 'picks_hidden', 'saved_by'] end) from horsegpt.horse_tags x where exists (select 1 from horsegpt.animals an where an.id = x.animal_id and an.owner_id = v_me)), '[]'),
    'horse_tag_notes', coalesce((select jsonb_agg(to_jsonb(x)) from horsegpt_lockbox.horse_tag_notes x where x.for_owner = v_me and exists (select 1 from horsegpt.animals an where an.id = x.animal_id and an.owner_id = v_me)), '[]'),
    'horse_alerts', coalesce((select jsonb_agg(to_jsonb(x)) from horsegpt.horse_alerts x where (x.created_by = v_me or (horsegpt.horse_alert_stands(x.id) and exists (select 1 from horsegpt.animals an where an.id = x.animal_id and an.owner_id = v_me)))), '[]'),
    'horse_heights', coalesce((select jsonb_agg(to_jsonb(x)) from horsegpt.horse_heights x where (x.created_by = v_me or exists (select 1 from horsegpt.animals an where an.id = x.animal_id and an.owner_id = v_me))), '[]'),
    'horse_id_photos', coalesce((select jsonb_agg(to_jsonb(x)) from horsegpt.horse_id_photos x where (x.updated_by = v_me or exists (select 1 from horsegpt.animals an where an.id = x.animal_id and an.owner_id = v_me))), '[]'),
    'horse_lists', coalesce((select jsonb_agg(to_jsonb(x) - 'user_id' || jsonb_build_object('horses', (select jsonb_agg(i.animal_id) from horsegpt.horse_list_items i where i.list_id = x.id))) from horsegpt.horse_lists x where x.user_id = v_me), '[]'),
    'horse_cards', coalesce((select jsonb_agg(to_jsonb(x)) from horsegpt.horse_cards x where (x.created_by = v_me or (horsegpt.horse_card_stands(x.id) and exists (select 1 from horsegpt.animals an where an.id = x.animal_id and an.owner_id = v_me)))), '[]'),
    'horse_page_visits', coalesce((select jsonb_agg(to_jsonb(x)) from horsegpt.horse_views x where (exists (select 1 from horsegpt.animals an where an.id = x.animal_id and an.owner_id = v_me))), '[]'),
    'horse_people_contacts', coalesce((select jsonb_agg(to_jsonb(x) - 'saved_by') from horsegpt_lockbox.horse_person_contacts x where x.saved_by = v_me), '[]'),
    'horse_dna_tests', coalesce((select jsonb_agg(to_jsonb(x)) from horsegpt.horse_dna_tests x where (x.created_by = v_me or exists (select 1 from horsegpt.animals an where an.id = x.animal_id and an.owner_id = v_me))), '[]'),
    'horse_record_answers', coalesce((select jsonb_agg(to_jsonb(x) - 'answered_by') from horsegpt.horse_record_answers x where x.answered_by = v_me), '[]'),
    'horse_result_videos', coalesce((select jsonb_agg(to_jsonb(x) - 'tied_by') from horsegpt.horse_result_videos x where x.tied_by = v_me), '[]'),
    'horse_video_links', coalesce((select jsonb_agg(to_jsonb(x)) from horsegpt.horse_video_links x where (x.added_by = v_me or exists (select 1 from horsegpt.animals an where an.id = x.animal_id and an.owner_id = v_me))), '[]'),
    'horse_quiet_reminders', coalesce((select jsonb_agg(to_jsonb(x) - 'stopped_by') from horsegpt.horse_quiet_events x where x.stopped_by = v_me), '[]'),
    'horse_merges', coalesce((select jsonb_agg(to_jsonb(x) - 'merged_by') from horsegpt.horse_merges x where x.merged_by = v_me), '[]'),
    'result_marks', coalesce((select jsonb_agg(to_jsonb(x) - 'user_id') from horsegpt.result_marks x where x.user_id = v_me), '[]'),
    'result_votes', coalesce((select jsonb_agg(to_jsonb(x) - 'user_id') from horsegpt.result_votes x where x.user_id = v_me), '[]'),
    'result_favorites', coalesce((select jsonb_agg(to_jsonb(x) - 'user_id') from horsegpt.result_favorites x where x.user_id = v_me), '[]'),
    'result_follows', coalesce((select jsonb_agg(to_jsonb(x) - 'user_id' - 'seen_keys' - 'told_keys') from horsegpt.result_follows x where x.user_id = v_me), '[]'),
    'result_guesses', coalesce((select jsonb_agg(to_jsonb(x) - 'user_id') from horsegpt.result_guesses x where x.user_id = v_me), '[]'),
    'result_challenges_started', coalesce((select jsonb_agg(to_jsonb(x) - 'owner_id') from horsegpt.result_challenges x where x.owner_id = v_me), '[]'),
    'result_challenges_joined', coalesce((select jsonb_agg(to_jsonb(x) - 'user_id') from horsegpt.result_challenge_entries x where x.user_id = v_me), '[]'),
    'result_videos', coalesce((select jsonb_agg(to_jsonb(x) - 'user_id') from horsegpt.result_videos x where x.user_id = v_me), '[]'),
    'contact_shared_with', coalesce((select jsonb_agg(to_jsonb(x) - 'user_id') from horsegpt.follow_contacts x where x.user_id = v_me), '[]'),
    'feed_settings', coalesce((select jsonb_agg(to_jsonb(x) - 'user_id') from horsegpt.social_prefs x where x.user_id = v_me), '[]'),
    'comment_likes', coalesce((select jsonb_agg(to_jsonb(x) - 'user_id') from horsegpt.comment_likes x where x.user_id = v_me), '[]'),
    'post_edits', coalesce((select jsonb_agg(to_jsonb(e)) from horsegpt.post_edits e join horsegpt.posts p on p.id = e.post_id where p.author = v_me), '[]'),
    'groups_joined', coalesce((select jsonb_agg(to_jsonb(x) - 'user_id') from horsegpt.group_members x where x.user_id = v_me), '[]'))
    || horsegpt.crew_my_data(v_me);
end $function$;

CREATE OR REPLACE FUNCTION horsegpt.guardian_teen_activity(p_teen uuid, p_limit integer DEFAULT 100)
 RETURNS TABLE(kind text, at timestamp with time zone, ref uuid, detail text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_t uuid := horsegpt.guardian_teen_link(p_teen); v_n int := greatest(1, least(coalesce(p_limit, 100), 500));
begin
  if v_t is null then raise exception 'HG_NOT_PARENT: only a linked parent can see this' using errcode = '42501'; end if;
  insert into horsegpt_lockbox.guardian_views (guardian_link, minor_link, what) values (horsegpt_lockbox.my_link(), v_t, 'activity');
  return query
    -- The newest of each kind, so a busy group never pushes who the teen follows off the page.
    select y.kind, y.at, y.ref, y.detail from (
     select x.*, row_number() over (partition by x.kind order by x.at desc) as nth from (
      select 'follows'::text as kind, f.created_at as at, f.target_id as ref,
             f.target_kind || ': ' || coalesce((select a.first_name || ' ' || a.last_name from horsegpt.accounts a
                                                where f.target_kind = 'member' and a.user_id = f.target_id),
                                               (select p.name from horsegpt.profiles p where p.id = f.target_id), '') as detail
        from horsegpt.follows f where f.follower = p_teen
      union all
      select 'followed_by', f.created_at, f.follower,
             coalesce((select a.first_name || ' ' || a.last_name from horsegpt.accounts a where a.user_id = f.follower), '')
        from horsegpt.follows f where f.target_kind = 'member' and f.target_id = p_teen
      union all
      select 'post', p.created_at, p.id, case when p.kind = 'story' then 'Story: ' else '' end || case when p.state in ('draft', 'scheduled', 'archived', 'deleted') then '(' || p.state || ') ' else '' end
             || left(coalesce(p.body, 'Photo or video'), 500) from horsegpt.posts p where p.author = p_teen
      union all
      select 'comment', c.created_at, c.post_id, left(c.body, 500) from horsegpt.post_comments c where c.author = p_teen
      union all
      select 'comment_received', c.created_at, c.post_id, left(horsegpt.safe_name(c.author) || ': ' || c.body, 500)
        from horsegpt.post_comments c join horsegpt.posts p on p.id = c.post_id where p.author = p_teen and c.author <> p_teen and c.hidden_at is null
      union all
      select 'group_message', g.created_at, g.group_id, left(coalesce(g.body, ''), 500)
        from horsegpt_lockbox.group_messages g where g.sender_link = v_t
      union all
      select 'group_message_received', g.created_at, g.group_id,
             left(horsegpt.safe_name(horsegpt.user_of_link(g.sender_link)) || ': ' || coalesce(g.body, ''), 500)
        from horsegpt_lockbox.group_messages g
        join horsegpt.group_members gm on gm.group_id = g.group_id and gm.user_id = p_teen and gm.status = 'active'
       where g.sender_link <> v_t and g.hidden_at is null
      union all
      select case when p.author = p_teen then 'group_message' else 'group_message_received' end, p.created_at, p.group_id,
             left(horsegpt.safe_name(p.author) || ': ' || coalesce(p.body, ''), 500)
        from horsegpt.group_posts p
        join horsegpt.group_members gm on gm.group_id = p.group_id and gm.user_id = p_teen and gm.status = 'active'
       where p.hidden_at is null
      union all
      select 'group_message_received', p.created_at, p.group_id, left(horsegpt.safe_name(p.author) || ': ' || coalesce(p.body, 'Photo or video'), 500)
        from horsegpt.posts p join horsegpt.group_members gm on gm.group_id = p.group_id and gm.user_id = p_teen and gm.status = 'active'
       where p.state = 'live' and p.hidden_at is null and p.author <> p_teen
      union all
      select case when m.sender_id = p_teen then 'group_message' else 'group_message_received' end, m.created_at, m.barn_id,
             left(horsegpt.safe_name(m.sender_id) || ': ' || m.body, 500)
        from horsegpt.barn_messages m
       where m.to_user_id is null and (m.sender_id = p_teen or horsegpt._barn_access(p_teen, m.barn_id, 'team'))
      union all
      select 'direct_message', d.created_at, d.thread_id, left(coalesce(d.body, ''), 500)
        from horsegpt_lockbox.dm_messages d where d.sender_link = v_t
      union all
      select case when b.sender_id = p_teen then 'direct_message' else 'direct_message_received' end, b.created_at, b.thread_id,
             left(horsegpt.safe_name(case when t.member_a = p_teen then t.member_b else t.member_a end) || ': ' || b.body, 500)
        from horsegpt.barnline_messages b join horsegpt.barnline_threads t on t.id = b.thread_id
       where p_teen in (t.member_a, t.member_b)
      union all
      select case when m.sender_id = p_teen then 'direct_message' else 'direct_message_received' end, m.created_at, m.barn_id,
             left(horsegpt.safe_name(case when m.sender_id = p_teen then m.to_user_id else m.sender_id end) || ': ' || m.body, 500)
        from horsegpt.barn_messages m where m.to_user_id is not null and p_teen in (m.sender_id, m.to_user_id)
      union all
      -- What was taken away while the teen was part of it. A private chat shows the other side's messages on its own page.
      select case when k.place = 'dm' or k.to_user is not null then 'direct_message' else 'group_message' end || case when k.sender_link = v_t then '' else '_received' end, k.created_at, k.chat,
             left(horsegpt.safe_name(horsegpt.user_of_link(k.sender_link)) || ': ' || horsegpt._kept_words(k.body), 500)
        from horsegpt_lockbox.msg_removed k where v_t = any (k.minors) and (k.place <> 'dm' or k.sender_link = v_t)
      union all
      select case when p_teen = r.asker_id then 'money_request' else 'money_request_received' end, r.created_at, r.id,
             left(horsegpt.safe_name(case when p_teen = r.asker_id then r.payer_id else r.asker_id end) || ': ' || horsegpt.cash_dollars(r.amount_cents) || coalesce(', ' || r.note, ''), 500)
        from horsegpt.cash_requests r where p_teen in (r.asker_id, r.payer_id)
      union all
      select case when p_teen = c.from_owner_id then 'money_sent' else 'money_received' end, c.finished_at, c.id,
             left(horsegpt.safe_name(case when p_teen = c.from_owner_id then c.to_owner_id else c.from_owner_id end) || ': ' || horsegpt.cash_dollars(c.amount_cents) || coalesce(', ' || c.note, ''), 500)
        from horsegpt.cash_transfers c where p_teen in (c.from_owner_id, c.to_owner_id) and c.accepted_at is not null and c.status = 'released'
      union all
      -- A job a teen does here: the offers, agreements and pay, in the same words the teen reads, never cut short.
      select w.kind, w.at, w.ref, w.detail from horsegpt.crew_teen_words(p_teen) w
     ) x) y where y.nth <= v_n order by y.at desc;
end $function$;

-- A member's account is deleted: the crew records they typed for a barn go to the barn's owner. What they kept for themselves goes with them.
create function horsegpt.crew_barn_handover()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update horsegpt.crew_setup x set created_by = p.owner_id from horsegpt.profiles p where p.id = x.barn_id and x.created_by = old.id and p.owner_id <> old.id;
  update horsegpt.crew_housing x set created_by = p.owner_id from horsegpt.profiles p where p.id = x.barn_id and x.created_by = old.id and p.owner_id <> old.id;
  update horsegpt.crew_applicants x set created_by = p.owner_id from horsegpt.profiles p where p.id = x.barn_id and x.created_by = old.id and p.owner_id <> old.id;
  update horsegpt.crew_runs x set created_by = p.owner_id from horsegpt.profiles p where p.id = x.barn_id and x.created_by = old.id and p.owner_id <> old.id;
  update horsegpt.crew_terms x set created_by = p.owner_id from horsegpt.money_crew c join horsegpt.profiles p on p.id = c.barn_id where c.id = x.crew_id and x.created_by = old.id and p.owner_id <> old.id;
  update horsegpt.crew_paper_marks x set created_by = p.owner_id from horsegpt.money_crew c join horsegpt.profiles p on p.id = c.barn_id where c.id = x.crew_id and x.created_by = old.id and p.owner_id <> old.id;
  update horsegpt.crew_stays x set created_by = p.owner_id from horsegpt.money_crew c join horsegpt.profiles p on p.id = c.barn_id where c.id = x.crew_id and x.created_by = old.id and p.owner_id <> old.id;
  update horsegpt.crew_agreements x set created_by = p.owner_id from horsegpt.money_crew c join horsegpt.profiles p on p.id = c.barn_id where c.id = x.crew_id and x.created_by = old.id and p.owner_id <> old.id;
  update horsegpt.crew_credits x set created_by = p.owner_id from horsegpt.money_crew c join horsegpt.profiles p on p.id = c.barn_id where c.id = x.crew_id and x.created_by = old.id and p.owner_id <> old.id;
  update horsegpt.crew_references x set created_by = p.owner_id from horsegpt.crew_applicants a join horsegpt.profiles p on p.id = a.barn_id where a.id = x.applicant_id and x.created_by = old.id and p.owner_id <> old.id;
  update horsegpt.crew_offers x set created_by = p.owner_id from horsegpt.crew_applicants a join horsegpt.profiles p on p.id = a.barn_id where a.id = x.applicant_id and x.created_by = old.id and p.owner_id <> old.id;
  return old;
end $$;
create trigger horsegpt_crew_handover before delete on auth.users for each row execute function horsegpt.crew_barn_handover();
revoke all on function horsegpt.crew_teen_words(uuid), horsegpt.crew_mine(), horsegpt.crew_my_data(uuid), horsegpt.crew_barn_handover() from public, anon, authenticated;
grant execute on function horsegpt.crew_mine() to authenticated;
