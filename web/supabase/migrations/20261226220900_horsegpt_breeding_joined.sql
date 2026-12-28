-- Breeding and Stallions together with Horse Health, Messages and Directory (20261226190000): two functions they share, and a contract's words kept from a teen with no linked parent.
-- Changes no saved row. Undo: web/supabase/undo/UNDO_20261226220900_horsegpt_breeding_joined.sql

-- 1) A contract is an adult's own words. The person reading is under 18 and no parent is linked now (one may have been when it was sent): they see that there is a contract, its terms and who signed, not the words.
create or replace function horsegpt.breeding_words_hidden()
returns boolean language sql stable security definer set search_path = '' as $$
  select horsegpt.is_minor_account((select auth.uid())) and not horsegpt.is_linked_parent(null, (select auth.uid()));
$$;
create policy breeding_contracts_words on horsegpt.breeding_contracts as restrictive for select to authenticated using (not (select horsegpt.breeding_words_hidden()));
create policy breeding_contract_templates_words on horsegpt.breeding_contract_templates as restrictive for select to authenticated using (not (select horsegpt.breeding_words_hidden()));
create or replace function horsegpt.breeding_contract_words(p_stallion uuid)
returns text language plpgsql stable security definer set search_path = '' as $$
begin
  if not (horsegpt.stallion_side(p_stallion) or horsegpt.horse_owner_or_parent(p_stallion)) then raise exception 'HG_NOT_FOUND: that stallion is not yours' using errcode = '42501'; end if;
  return coalesce((select t.body from horsegpt.breeding_contract_templates t where t.stallion_animal_id = p_stallion and not horsegpt.breeding_words_hidden()),
                  (select s.value #>> '{}' from horsegpt.system_settings s where s.key = 'breeding_contract_starter'));
end $$;

-- The contracts of one booking for either side, newest first. body and done_note come back empty, with words_hidden true, for a teen with no linked parent.
create or replace function horsegpt.breeding_contract_list(p_breeding uuid, p_limit int default 20)
returns table (id uuid, terms jsonb, body text, state text, on_paper boolean, sent_at timestamptz, done_at timestamptz, done_note text, words_hidden boolean, signatures jsonb)
language sql stable security definer set search_path = '' as $$
  select c.id, c.terms, case when not h.hidden then c.body end, c.state, c.on_paper, c.sent_at, c.done_at, case when not h.hidden then c.done_note end, h.hidden,
         (select coalesce(jsonb_agg(jsonb_build_object('side', s.side, 'typed_name', s.typed_name, 'for_minor', s.for_minor, 'signed_at', s.signed_at, 'words_mark', s.words_mark) order by s.signed_at), '[]'::jsonb)
            from horsegpt.breeding_contract_signatures s where s.contract_id = c.id)
    from horsegpt.breeding_contracts c cross join (select horsegpt.breeding_words_hidden() as hidden) h
   where c.breeding_id = p_breeding and horsegpt.breeding_party(p_breeding) is not null
   order by c.sent_at desc limit greatest(1, least(coalesce(p_limit, 20), 100));
$$;

-- 2) What keeps a horse from being put together with a copy. Every line that was there stays; the five last ones are Breeding's.
CREATE OR REPLACE FUNCTION horsegpt.horse_merge_busy(p_animal uuid)
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select b.home from (
  select 'animal_disputes' where exists (select 1 from horsegpt.animal_disputes x where x.animal_id = p_animal)
  union all select 'animal_leases' where exists (select 1 from horsegpt.animal_leases x where x.animal_id = p_animal)
  union all select 'animal_liens' where exists (select 1 from horsegpt.animal_liens x where x.animal_id = p_animal)
  union all select 'animal_transfers' where exists (select 1 from horsegpt.animal_transfers x where x.animal_id = p_animal)
  union all select 'barn_cameras' where exists (select 1 from horsegpt.barn_cameras x where x.animal_id = p_animal)
  union all select 'barn_horses' where exists (select 1 from horsegpt.barn_horses x where x.animal_id = p_animal)
  union all select 'board_plans' where exists (select 1 from horsegpt.board_plans x where x.animal_id = p_animal)
  union all select 'bookings' where exists (select 1 from horsegpt.bookings x where x.animal_id = p_animal)
  union all select 'breedings' where exists (select 1 from horsegpt.breedings x where x.foal_animal_id = p_animal)
  union all select 'breedings' where exists (select 1 from horsegpt.breedings x where x.mare_animal_id = p_animal)
  union all select 'breedings' where exists (select 1 from horsegpt.breedings x where x.recipient_animal_id = p_animal)
  union all select 'breedings' where exists (select 1 from horsegpt.breedings x where x.stallion_animal_id = p_animal)
  union all select 'care_helper_asks' where exists (select 1 from horsegpt.care_helper_asks x where x.animal_id = p_animal)
  union all select 'care_invites' where exists (select 1 from horsegpt.care_invites x where x.animal_id = p_animal)
  union all select 'client_contracts' where exists (select 1 from horsegpt.client_contracts x where x.animal_id = p_animal)
  union all select 'entries' where exists (select 1 from horsegpt.entries x where x.animal_id = p_animal)
  union all select 'groups' where exists (select 1 from horsegpt.groups x where x.animal_id = p_animal)
  union all select 'horse_links' where exists (select 1 from horsegpt.horse_links x where x.animal_id = p_animal)
  union all select 'horse_shares' where exists (select 1 from horsegpt.horse_shares x where x.animal_id = p_animal)
  union all select 'invoice_lines' where exists (select 1 from horsegpt.invoice_lines x where x.animal_id = p_animal)
  union all select 'listings' where exists (select 1 from horsegpt.listings x where x.animal_id = p_animal)
  union all select 'ownership_changes' where exists (select 1 from horsegpt.ownership_changes x where x.animal_id = p_animal)
  union all select 'planned_crosses' where exists (select 1 from horsegpt.planned_crosses x where x.mare_animal_id = p_animal)
  union all select 'planned_crosses' where exists (select 1 from horsegpt.planned_crosses x where x.stallion_animal_id = p_animal)
  union all select 'provider_horses' where exists (select 1 from horsegpt.provider_horses x where x.animal_id = p_animal)
  union all select 'race_entries' where exists (select 1 from horsegpt.race_entries x where x.animal_id = p_animal)
  union all select 'racing_partnerships' where exists (select 1 from horsegpt.racing_partnerships x where x.animal_id = p_animal)
  union all select 'sale_results' where exists (select 1 from horsegpt.sale_results x where x.animal_id = p_animal)
  union all select 'sales_leads' where exists (select 1 from horsegpt.sales_leads x where x.animal_id = p_animal)
  union all select 'stall_bookings' where exists (select 1 from horsegpt.stall_bookings x where x.animal_id = p_animal)
  union all select 'stallion_details' where exists (select 1 from horsegpt.stallion_details x where x.animal_id = p_animal)
  union all select 'stallion_semen_log' where exists (select 1 from horsegpt.stallion_semen_log x where x.animal_id = p_animal)
  union all select 'safety_checkins' where exists (select 1 from horsegpt_lockbox.safety_checkins x where x.animal_id = p_animal)
  union all select 'offer_bookings' where exists (select 1 from horsegpt.offer_bookings x where x.animal_id = p_animal)
  union all select 'biz_workbooks' where exists (select 1 from horsegpt.biz_workbooks x where x.animal_id = p_animal)
  union all select 'biz_asks' where exists (select 1 from horsegpt.biz_asks x where p_animal = any(x.horse_ids))
  union all select 'stallion_seasons' where exists (select 1 from horsegpt.stallion_seasons x where x.animal_id = p_animal)
  union all select 'breeding_rights' where exists (select 1 from horsegpt.breeding_rights x where x.stallion_animal_id = p_animal)
  union all select 'breeding_contract_templates' where exists (select 1 from horsegpt.breeding_contract_templates x where x.stallion_animal_id = p_animal)
  union all select 'offspring_choices' where exists (select 1 from horsegpt.offspring_choices x where x.parent_animal_id = p_animal)
  union all select 'offspring_choices' where exists (select 1 from horsegpt.offspring_choices x where x.foal_animal_id = p_animal)) b(home) limit 1;
$function$;

-- 3) Download my data. What Breeding and Stallions keeps about the signed-in member: their own breedings, what was asked of their stallion or mare, and what they typed. Another person shows by name, never by id.
-- Left out: a foaling device's code (it works like a key), a signature's fingerprint, and the private note somebody else wrote on a breeding.
create or replace function horsegpt.breeding_my_data()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); v_ids uuid[]; v_runs uuid[]; v_hidden boolean := horsegpt.breeding_words_hidden();
  who constant text[] := array['created_by', 'answered_by', 'saved_by', 'sent_by', 'signed_by', 'asked_by', 'decided_by', 'user_id', 'added_by', 'raised_by', 'taken_by', 'ended_by', 'owner_id'];
begin
  if v_me is null then return '{}'; end if;
  -- Breedings I typed or asked for, and those on a mare or stallion I own.
  select coalesce(array_agg(b.id), '{}') into v_ids from horsegpt.breedings b
   where b.created_by = v_me or exists (select 1 from horsegpt.animals an where an.owner_id = v_me and an.id in (b.mare_animal_id, b.stallion_animal_id));
  -- Of those, the foal watches that are mine to run.
  select coalesce(array_agg(b.id), '{}') into v_runs from horsegpt.breedings b left join horsegpt.animals an on an.id = b.mare_animal_id
   where b.id = any (v_ids) and (an.owner_id = v_me or (b.mare_animal_id is null and b.created_by = v_me));
  return jsonb_build_object(
    'breedings', coalesce((select jsonb_agg(to_jsonb(x) - who - case when x.created_by = v_me then '' else 'notes' end || jsonb_build_object('written_by', horsegpt.display_name_safe(x.created_by))) from horsegpt.breedings x where x.id = any (v_ids)), '[]'),
    'planned_crosses', coalesce((select jsonb_agg(to_jsonb(x) - who) from horsegpt.planned_crosses x where x.owner_id = v_me), '[]'),
    'stallion_details', coalesce((select jsonb_agg(to_jsonb(x)) from horsegpt.stallion_details x join horsegpt.animals an on an.id = x.animal_id and an.owner_id = v_me), '[]'),
    'stallion_semen_log', coalesce((select jsonb_agg(to_jsonb(x) - who) from horsegpt.stallion_semen_log x where x.owner_id = v_me), '[]'),
    'stallionrow_tanks', coalesce((select jsonb_agg(to_jsonb(x) - who) from horsegpt.stallionrow_tanks x where x.owner_id = v_me), '[]'),
    'stallionrow_breedings', coalesce((select jsonb_agg(to_jsonb(x) - who) from horsegpt.stallionrow_breedings x where x.owner_id = v_me), '[]'),
    'stallionrow_public_pages', coalesce((select jsonb_agg(to_jsonb(x) - who - 'claim_token') from horsegpt.stallionrow_public_pages x where x.owner_id = v_me), '[]'),
    'stallion_seasons', coalesce((select jsonb_agg(to_jsonb(x) - who) from horsegpt.stallion_seasons x where x.created_by = v_me or exists (select 1 from horsegpt.animals an where an.id = x.animal_id and an.owner_id = v_me)), '[]'),
    'breeding_rights', coalesce((select jsonb_agg(to_jsonb(x) - who) from horsegpt.breeding_rights x where x.created_by = v_me or exists (select 1 from horsegpt.animals an where an.id = x.stallion_animal_id and an.owner_id = v_me)), '[]'),
    'breeding_contract_templates', coalesce((select jsonb_agg(to_jsonb(x) - who) from horsegpt.breeding_contract_templates x where not v_hidden and (x.saved_by = v_me or exists (select 1 from horsegpt.animals an where an.id = x.stallion_animal_id and an.owner_id = v_me))), '[]'),
    'breeding_contracts', coalesce((select jsonb_agg(to_jsonb(x) - who - case when v_hidden then array['body', 'done_note'] else '{}'::text[] end || jsonb_build_object(
        'signatures', (select jsonb_agg(jsonb_build_object('side', s.side, 'typed_name', s.typed_name, 'for_minor', s.for_minor, 'signed_at', s.signed_at)) from horsegpt.breeding_contract_signatures s where s.contract_id = x.id)))
      from horsegpt.breeding_contracts x where x.breeding_id = any (v_ids) or x.sent_by = v_me or exists (select 1 from horsegpt.breeding_contract_signatures g where g.contract_id = x.id and g.signer = v_me)), '[]'),
    'breeding_certificates', coalesce((select jsonb_agg(to_jsonb(x) - who) from horsegpt.breeding_certificates x where x.breeding_id = any (v_ids) or x.signed_by = v_me), '[]'),
    'semen_orders', coalesce((select jsonb_agg(to_jsonb(x) - who || jsonb_build_object('asked_by', horsegpt.display_name_safe(x.asked_by))) from horsegpt.semen_orders x where x.breeding_id = any (v_ids) or x.asked_by = v_me), '[]'),
    'foal_watch_people', coalesce((select jsonb_agg(to_jsonb(x) - who || jsonb_build_object('person', horsegpt.display_name_safe(x.user_id))) from horsegpt.foal_watch_people x where x.breeding_id = any (v_runs) or v_me in (x.user_id, x.added_by)), '[]'),
    'foal_alarms', coalesce((select jsonb_agg(to_jsonb(x) - who - case when x.raised_by is distinct from v_me and horsegpt.blocks_between(x.raised_by, v_me) then 'note' else '' end) from horsegpt.foal_alarms x where x.breeding_id = any (v_runs) or v_me in (x.raised_by, x.taken_by, x.ended_by)), '[]'),
    'foal_devices', coalesce((select jsonb_agg(to_jsonb(x) - 'token') from horsegpt_lockbox.foal_devices x where x.breeding_id = any (v_runs)), '[]'),
    'offspring_choices', coalesce((select jsonb_agg(to_jsonb(x) - who) from horsegpt.offspring_choices x where x.decided_by = v_me or exists (select 1 from horsegpt.animals an where an.id = x.parent_animal_id and an.owner_id = v_me)), '[]'));
end $$;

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
               from horsegpt_lockbox.dm_messages d where d.sender_link = v_link
                and not exists (select 1 from horsegpt_lockbox.msg_extras e where e.message_id = d.id and e.deleted_at is not null)), '[]'),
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
  -- What Messages keeps: what I wrote, picked, saved and set, and what my pages answer by themselves. Other people's words are not mine to download.
  || jsonb_build_object(
    'group_messages_sent', coalesce((select jsonb_agg(jsonb_build_object('group', d.group_id, 'body', d.body, 'at', d.created_at)) from horsegpt_lockbox.group_messages d where d.sender_link = v_link and not exists (select 1 from horsegpt_lockbox.msg_extras e where e.message_id = d.id and e.deleted_at is not null)), '[]'),
    'barn_messages_sent', coalesce((select jsonb_agg(jsonb_build_object('barn', b.barn_id, 'body', b.body, 'at', b.created_at)) from horsegpt.barn_messages b where b.sender_id = v_me), '[]'),
    'message_files_and_replies', coalesce((select jsonb_agg(to_jsonb(e) - array['sender_link', 'client_id', 'pinned_by', 'deleted_at']) from horsegpt_lockbox.msg_extras e where e.sender_link = v_link and e.deleted_at is null and (exists (select 1 from horsegpt_lockbox.dm_messages d where d.id = e.message_id) or exists (select 1 from horsegpt_lockbox.group_messages d where d.id = e.message_id) or exists (select 1 from horsegpt.barn_messages d where d.id = e.message_id))), '[]'),
    'message_earlier_words', coalesce((select jsonb_agg(to_jsonb(w)) from horsegpt_lockbox.msg_edits w join horsegpt_lockbox.msg_extras e on e.message_id = w.message_id where e.sender_link = v_link and e.deleted_at is null and (exists (select 1 from horsegpt_lockbox.dm_messages d where d.id = e.message_id) or exists (select 1 from horsegpt_lockbox.group_messages d where d.id = e.message_id) or exists (select 1 from horsegpt.barn_messages d where d.id = e.message_id))), '[]'),
    'message_reactions', coalesce((select jsonb_agg(to_jsonb(x) - 'link_id') from horsegpt_lockbox.msg_reactions x where x.link_id = v_link), '[]'),
    'message_poll_votes', coalesce((select jsonb_agg(to_jsonb(x) - 'link_id') from horsegpt_lockbox.msg_votes x where x.link_id = v_link), '[]'),
    'messages_saved', coalesce((select jsonb_agg(to_jsonb(x) - 'link_id') from horsegpt_lockbox.msg_saved x where x.link_id = v_link), '[]'),
    'messages_for_later', coalesce((select jsonb_agg(to_jsonb(x) - 'link_id') from horsegpt_lockbox.msg_later x where x.link_id = v_link), '[]'),
    'chat_choices', coalesce((select jsonb_agg(to_jsonb(x) - array['link_id', 'typing_at']) from horsegpt_lockbox.msg_state x where x.link_id = v_link), '[]'),
    'message_settings', coalesce((select jsonb_agg(to_jsonb(x) - 'link_id') from horsegpt_lockbox.msg_prefs x where x.link_id = v_link), '[]'),
    'message_rules_for_a_child', coalesce((select jsonb_agg(jsonb_build_object('child', horsegpt.display_name(horsegpt.user_of_link(x.minor_link)), 'private_off', x.private_off, 'groups_off', x.groups_off, 'set_at', x.set_at)) from horsegpt_lockbox.minor_message_rules x where v_link in (x.minor_link, x.set_by)), '[]'),
    'page_automatic_replies', coalesce((select jsonb_agg(to_jsonb(x)) from horsegpt_lockbox.page_reply_setup x where exists (select 1 from horsegpt.profiles p where p.id = x.page_id and p.owner_id = v_me)), '[]'),
    'page_saved_replies', coalesce((select jsonb_agg(to_jsonb(x)) from horsegpt_lockbox.page_replies x where exists (select 1 from horsegpt.profiles p where p.id = x.page_id and p.owner_id = v_me)), '[]'),
    'page_updates_sent', coalesce((select jsonb_agg(to_jsonb(x) - 'author_link') from horsegpt_lockbox.page_message_updates x where x.author_link = v_link or exists (select 1 from horsegpt.profiles p where p.id = x.page_id and p.owner_id = v_me)), '[]'))
  -- What Horse Health keeps: how a record I wrote or own changed, my links and who opened them, asks and fever watches. A record its owner keeps to themselves stays out.
  || jsonb_build_object(
    'health_record_changes', coalesce((select jsonb_agg(to_jsonb(x) - 'changed_by') from horsegpt.care_record_history x where x.written_by = v_me or (not coalesce((x.before ->> 'only_me')::boolean, false) and exists (select 1 from horsegpt.animals an where an.id = x.animal_id and an.owner_id = v_me))), '[]'),
    'health_links', coalesce((select jsonb_agg(to_jsonb(x) - 'maker_id' - 'path' || jsonb_build_object(
        'opened', (select jsonb_agg(jsonb_build_object('what', v.what, 'at', v.seen_at)) from horsegpt.health_share_views v where v.share_id = x.id),
        'notes', (select jsonb_agg(to_jsonb(n) - 'share_id') from horsegpt.health_share_notes n where n.share_id = x.id))) from horsegpt.health_shares x where x.maker_id = v_me), '[]'),
    'health_asks', coalesce((select jsonb_agg(to_jsonb(x) - 'asker_id' - 'decided_by' || jsonb_build_object('asked_by', horsegpt.display_name(x.asker_id))) from horsegpt.health_asks x where x.asker_id = v_me or exists (select 1 from horsegpt.animals an where an.id = x.animal_id and an.owner_id = v_me)), '[]'),
    'health_watches', coalesce((select jsonb_agg(to_jsonb(x) - 'created_by') from horsegpt.health_watches x where x.created_by = v_me or exists (select 1 from horsegpt.animals an where an.id = x.animal_id and an.owner_id = v_me)), '[]'))
  -- What Breeding and Stallions keeps: breedings, seasons, rights, contracts, certificates, semen orders, foal watches and offspring choices.
  || horsegpt.breeding_my_data();
end $function$;

revoke all on function horsegpt.breeding_words_hidden(), horsegpt.breeding_contract_list(uuid, int), horsegpt.breeding_my_data() from public, anon, authenticated;
grant execute on function horsegpt.breeding_words_hidden(), horsegpt.breeding_contract_list(uuid, int) to authenticated;
