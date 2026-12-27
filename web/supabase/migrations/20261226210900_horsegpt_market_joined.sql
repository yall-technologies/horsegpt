-- The Marketplace together with the apps before it.
-- 1) One way to report an ad: report_ad and the staff reports page, from the safety fixes (20261226110000 and 130000). What the Marketplace adds is the wait:
--    once enough members have an open report on an ad, nobody else sees it until staff decide. Staff leave it up and it goes on as it was, or they hide it
--    and its seller can ask for a second look, like everyone else. A buyer in an open deal is told when the ad comes down.
-- 2) A copy of a horse that is in a sale or on a sale paper can't be put together with another copy.
-- 3) "Download my data" holds what the Marketplace keeps about a member (market_my_data). Left out: market_notices, which only says that a notice was sent,
--    and market_case_notes, what each side and staff wrote about a problem.
-- horse_merge_busy and my_data_export are as 20261226190000 left them, with these lines added. No merge place is used. Additive; changes no saved row.
-- Undo: web/supabase/undo/UNDO_20261226210900_horsegpt_market_joined.sql

create or replace function horsegpt.ad_report_opened() returns trigger language plpgsql security definer set search_path = '' as $$
declare v_title text; r record;
begin
  if (select count(distinct x.reporter) from horsegpt.reports x where x.exact_kind = 'listing' and x.target_id = new.target_id and x.status = 'open') < horsegpt.setting_int('ad_reports_to_hide', 3) then return null; end if;
  update horsegpt.listings set held_at = now() where id = new.target_id and held_at is null and hidden_at is null returning title into v_title;
  if not found then return null; end if;
  for r in select a.user_id from horsegpt.admins a loop
    perform horsegpt.notify(r.user_id, 'safety', 'ad_held', 'A reported ad is hidden until you decide', v_title, '/admin/reports', null, 'listing', new.target_id);
  end loop;
  return null;
end $$;
-- The automatic check has no reporter, so it never hides an ad by itself.
create trigger ad_report_opened after insert on horsegpt.reports for each row when (new.exact_kind = 'listing' and new.reporter is not null and new.status = 'open') execute function horsegpt.ad_report_opened();

create or replace function horsegpt.ad_report_closed() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update horsegpt.listings l set held_at = null where l.id = new.target_id and l.held_at is not null
     and not exists (select 1 from horsegpt.reports x where x.exact_kind = 'listing' and x.target_id = l.id and x.status = 'open' and x.reporter is not null);
  return null;
end $$;
create trigger ad_report_closed after update of status on horsegpt.reports for each row when (new.exact_kind = 'listing' and old.status = 'open' and new.status <> 'open') execute function horsegpt.ad_report_closed();

create or replace function horsegpt.ad_taken_down() returns trigger language plpgsql security definer set search_path = '' as $$
declare r record;
begin
  for r in select o.id, o.buyer_id from horsegpt.tradingpost_orders o where o.listing_uuid = new.id and o.status = 'open' and o.cancelled_at is null and o.done_at is null loop
    perform horsegpt.notify(r.buyer_id, 'safety', 'deal_ad_down', 'HorseGPT took down the ad for your deal', 'Look at the deal again before you pay or pick anything up.', '/market/deals/' || r.id, null, 'tradingpost_order', r.id);
  end loop;
  return null;
end $$;
create trigger ad_taken_down after update of hidden_at on horsegpt.listings for each row when (old.hidden_at is null and new.hidden_at is not null) execute function horsegpt.ad_taken_down();
revoke all on function horsegpt.ad_report_opened(), horsegpt.ad_report_closed(), horsegpt.ad_taken_down() from public, anon, authenticated;

create or replace function horsegpt.horse_merge_busy(p_animal uuid)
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
  union all select 'tradingpost_orders' where exists (select 1 from horsegpt.tradingpost_orders x where x.horse_uuid = p_animal)
  union all select 'dealpapers' where exists (select 1 from horsegpt.dealpapers x where x.horse_uuid = p_animal)) b(home) limit 1;
$function$;

-- What the Marketplace keeps about the signed-in member. The other person shows by name, never by id. What the other side wrote stays out, and so does
-- that an offer was under the seller's private lowest price.
create or replace function horsegpt.market_my_data() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); ids constant text[] := array['user_id', 'owner_id', 'buyer_id', 'seller_id', 'asked_by', 'payer_id', 'counterparty_id', 'sold_by', 'hidden_by', 'released_by', 'problem_by', 'cancelled_by', 'cancel_asked_by'];
begin
  if v_me is null then return '{}'; end if;
  return jsonb_build_object(
    'ads', coalesce((select jsonb_agg(to_jsonb(x) - ids
        || jsonb_build_object('private', (select to_jsonb(p) - array['id', 'listing_id'] from horsegpt.listing_private p where p.listing_id = x.id),
             'price_changes', (select jsonb_agg(to_jsonb(c) - array['id', 'listing_id'] order by c.created_at) from horsegpt.listing_price_changes c where c.listing_id = x.id),
             'group_boards', (select jsonb_agg(to_jsonb(g) - array['id', 'listing_id']) from horsegpt.listing_groups g where g.listing_id = x.id),
             'special_prices', (select jsonb_agg(to_jsonb(s) - array['id', 'listing_id']) from horsegpt.market_saver_prices s where s.listing_id = x.id)))
      from horsegpt.listings x where x.seller_id = v_me), '[]'),
    'ads_saved', coalesce((select jsonb_agg(to_jsonb(x) - ids) from horsegpt.listing_saves x where x.user_id = v_me), '[]'),
    'ad_searches_saved', coalesce((select jsonb_agg(to_jsonb(x) - ids) from horsegpt.listing_alerts x where x.owner_id = v_me), '[]'),
    'wanted_ads', coalesce((select jsonb_agg(to_jsonb(x) - ids) from horsegpt.market_wants x where x.user_id = v_me), '[]'),
    'ad_questions_asked', coalesce((select jsonb_agg(to_jsonb(x) - ids - 'answer') from horsegpt.listing_questions x where x.asked_by = v_me), '[]'),
    'ads_reported', coalesce((select jsonb_agg(jsonb_build_object('ad', x.target_id, 'reason', x.reason, 'note', x.note, 'status', x.status, 'at', x.created_at)) from horsegpt.reports x where x.reporter = v_me and x.exact_kind = 'listing'), '[]'))
  || jsonb_build_object(
    'offers', coalesce((select jsonb_agg(to_jsonb(x) - ids - 'too_low' - case when x.from_buyer = (x.buyer_id = v_me) then '' else 'note' end
        || jsonb_build_object('buyer', horsegpt.display_name(x.buyer_id), 'seller', horsegpt.display_name(x.seller_id)))
      from horsegpt.market_offers x where v_me in (x.buyer_id, x.seller_id) and (x.buyer_id = v_me or x.sent_at is not null)), '[]'),
    'visits_and_trials', coalesce((select jsonb_agg(to_jsonb(x) - ids - case when x.buyer_id = v_me then array['answer'] else array['who', 'note'] end
        || jsonb_build_object('buyer', horsegpt.display_name(x.buyer_id), 'seller', horsegpt.display_name(x.seller_id)))
      from horsegpt.market_visits x where v_me in (x.buyer_id, x.seller_id)), '[]'),
    'deals', coalesce((select jsonb_agg(to_jsonb(x) - ids - 'idempotency_key'
        - case when x.problem_by = v_me then '' else 'problem_reason' end - case when v_me in (x.cancelled_by, x.cancel_asked_by) then '' else 'cancel_reason' end
        || jsonb_build_object('buyer', horsegpt.display_name(x.buyer_id), 'seller', horsegpt.display_name(x.seller_id)))
      from horsegpt.tradingpost_orders x where v_me in (x.buyer_id, x.seller_id)), '[]'),
    'deal_card_payments', coalesce((select jsonb_agg(to_jsonb(x) - ids - 'stripe_session_id' - 'payment_intent') from horsegpt.market_payments x where x.payer_id = v_me), '[]'),
    'sale_papers', coalesce((select jsonb_agg(to_jsonb(x) - ids - case when x.status <> 'signed' and horsegpt.market_quiet_me(x.owner_id, x.counterparty_id) then array['body', 'terms', 'liens'] else '{}'::text[] end
        || jsonb_build_object('from', horsegpt.display_name(x.owner_id), 'to', horsegpt.display_name(x.counterparty_id)))
      from horsegpt.dealpapers x where v_me in (x.owner_id, x.counterparty_id)), '[]'))
  || jsonb_build_object(
    'shops', coalesce((select jsonb_agg(to_jsonb(x) - ids
        || jsonb_build_object('products', (select jsonb_agg(to_jsonb(p) - array['shop_id', 'search'] || jsonb_build_object('sizes', (select jsonb_agg(to_jsonb(v) - 'product_id') from horsegpt.shop_variants v where v.product_id = p.id)))
               from horsegpt.shop_products p where p.shop_id = x.id),
             'codes', (select jsonb_agg(to_jsonb(c) - 'shop_id') from horsegpt.shop_codes c where c.shop_id = x.id),
             'orders', (select jsonb_agg(to_jsonb(o) - ids - array['shop_id', 'offline_key', 'note'] || jsonb_build_object('buyer', coalesce(o.buyer_name, horsegpt.display_name(o.buyer_id)),
                 'items', (select jsonb_agg(to_jsonb(i) - 'order_id') from horsegpt.shop_order_lines i where i.order_id = o.id)))
               from horsegpt.shop_orders o where o.shop_id = x.id and o.placed_at is not null)))
      from horsegpt.shops x where x.owner_id = v_me), '[]'),
    'shop_orders_placed', coalesce((select jsonb_agg(to_jsonb(x) - ids - array['offline_key', 'code_id'] || jsonb_build_object('shop', (select s.name from horsegpt.shops s where s.id = x.shop_id),
        'items', (select jsonb_agg(to_jsonb(i) - 'order_id') from horsegpt.shop_order_lines i where i.order_id = x.id)))
      from horsegpt.shop_orders x where x.buyer_id = v_me), '[]'),
    'reorder_reminders', coalesce((select jsonb_agg(to_jsonb(x) - ids) from horsegpt.shop_reorders x where x.user_id = v_me), '[]'));
end $$;
revoke all on function horsegpt.market_my_data() from public, anon, authenticated;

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
  -- What the Marketplace keeps: my ads, wanted ads, offers, deals, papers, shops and orders.
  || horsegpt.market_my_data();
end $function$;
