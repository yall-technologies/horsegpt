-- "Download my data" now holds everything a member put in, not only the account, pages, chats and posts.
-- One read-only function: each part is the member's own rows in one table, by the column that says whose they are. Changes no saved row.
-- supabase/test/rls_my_records_export.mjs fails when a table with a member's rows is missing here. Undo: supabase/undo/UNDO_20261224199400_horsegpt_my_records_export.sql

create or replace function horsegpt.my_records_export()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); v_link uuid := horsegpt_lockbox.my_link();
  -- Door keys, sign-in codes and staff's own notes are not the member's data.
  v_hide text[] := array['token', 'token_hash', 'code', 'code_hash', 'claim_token', 'connection_code', 'website_code', 'link_id', 'key_hash', 'email_hash', 'phone_hash', 'ip_hash',
                         'sms_consent_ip_hash', 'invitee_email_hash', 'invitee_phone_hash', 'embedding', 'tsv', 'admin_note', 'review_note',
                         'hidden_by', 'handled_by', 'reviewed_by', 'resolved_by', 'decided_by', 'verified_by', 'changed_by'];
begin
  if v_link is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  return (select coalesce(jsonb_object_agg(p.part, p.rows), '{}'::jsonb) from (
    select 'acrebook_parcels' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.acrebook_parcels t where t.owner_id = v_me
    union all select 'affiliate_gate2' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.affiliate_gate2 t where t.owner_id = v_me
    union all select 'affiliate_tax_year' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.affiliate_tax_year t where t.user_id = v_me
    union all select 'agent_actions' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.agent_actions t where t.user_id = v_me
    union all select 'ai_reviews' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.ai_reviews t where t.user_id = v_me
    union all select 'animal_disputes' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.animal_disputes t where t.opened_by = v_me
    union all select 'animal_leases' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.animal_leases t where t.created_by = v_me or t.lessee_user_id = v_me
    union all select 'animal_liens' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.animal_liens t where t.created_by = v_me
    union all select 'animal_parentage' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.animal_parentage t where t.created_by = v_me
    union all select 'animal_photos' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.animal_photos t where t.uploaded_by = v_me
    union all select 'animal_ties' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.animal_ties t where t.party_user_id = v_me or t.created_by = v_me
    union all select 'animal_transfers' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.animal_transfers t where t.to_user = v_me or t.created_by = v_me
    union all select 'answer_feedback' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.answer_feedback t where t.giver = v_me
    union all select 'answer_reports' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.answer_reports t where t.reporter = v_me
    union all select 'answer_reward_credits' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.answer_reward_credits t where t.user_id = v_me
    union all select 'app_runs' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.app_runs t where t.owner_id = v_me
    union all select 'area_suggestion_votes' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.area_suggestion_votes t where t.voter_id = v_me
    union all select 'area_suggestions' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.area_suggestions t where t.author_id = v_me
    union all select 'arena_designs' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.arena_designs t where t.user_id = v_me
    union all select 'arena_layouts' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.arena_layouts t where t.user_id = v_me
    union all select 'auction_bids' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.auction_bids t where t.bidder_id = v_me
    union all select 'auctions' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.auctions t where t.host_id = v_me
    union all select 'barn_announcements' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.barn_announcements t where t.sender_id = v_me
    union all select 'barn_cameras' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.barn_cameras t where t.created_by = v_me
    union all select 'barn_horses' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.barn_horses t where t.added_by = v_me
    union all select 'barn_members' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.barn_members t where t.user_id = v_me
    union all select 'barn_messages' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.barn_messages t where t.sender_id = v_me or t.to_user_id = v_me
    union all select 'barn_places' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.barn_places t where t.created_by = v_me
    union all select 'barnboss_chores' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.barnboss_chores t where t.owner_id = v_me
    union all select 'barnboss_feed_boards' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.barnboss_feed_boards t where t.owner_id = v_me
    union all select 'barnboss_free_text' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.barnboss_free_text t where t.owner_id = v_me
    union all select 'barnkit_items' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.barnkit_items t where t.owner_id = v_me
    union all select 'barnledger_entries' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.barnledger_entries t where t.owner_id = v_me
    union all select 'barnledger_invoices' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.barnledger_invoices t where t.owner_id = v_me
    union all select 'barnledger_mileage' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.barnledger_mileage t where t.owner_id = v_me
    union all select 'barnledger_receipts' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.barnledger_receipts t where t.owner_id = v_me
    union all select 'barnpets_animals' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.barnpets_animals t where t.owner_id = v_me
    union all select 'bloodline_watches' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.bloodline_watches t where t.owner_id = v_me
    union all select 'board_plans' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.board_plans t where t.client_user_id = v_me or t.created_by = v_me
    union all select 'booking_offers' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.booking_offers t where t.owner_id = v_me
    union all select 'booking_slots' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.booking_slots t where t.created_by = v_me
    union all select 'bookings' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.bookings t where t.booked_by = v_me
    union all select 'brandbook_marks' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.brandbook_marks t where t.owner_id = v_me
    union all select 'breedings' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.breedings t where t.created_by = v_me
    union all select 'business_ai_questions' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.business_ai_questions t where t.user_id = v_me
    union all select 'business_enquiries' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.business_enquiries t where t.user_id = v_me
    union all select 'business_links' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.business_links t where t.user_id = v_me
    union all select 'business_scheduled_posts' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.business_scheduled_posts t where t.created_by = v_me
    union all select 'business_team_roles' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.business_team_roles t where t.user_id = v_me
    union all select 'calendar_events' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.calendar_events t where t.created_by = v_me
    union all select 'calendar_feeds' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.calendar_feeds t where t.user_id = v_me
    union all select 'care_helper_asks' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.care_helper_asks t where t.user_id = v_me
    union all select 'care_invites' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.care_invites t where t.created_by = v_me
    union all select 'care_notification_prefs' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.care_notification_prefs t where t.user_id = v_me
    union all select 'care_notifications' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.care_notifications t where t.user_id = v_me
    union all select 'care_records' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.care_records t where t.created_by = v_me
    union all select 'cash_wallets' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.cash_wallets t where t.owner_id = v_me
    union all select 'checklist_ticks' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.checklist_ticks t where t.done_by = v_me
    union all select 'checklists' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.checklists t where t.created_by = v_me
    union all select 'checkout_intents' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.checkout_intents t where t.account_id = v_me or t.beneficiary_id = v_me
    union all select 'client_contracts' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.client_contracts t where t.client_user_id = v_me or t.created_by = v_me
    union all select 'client_invoices' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.client_invoices t where t.client_user_id = v_me or t.created_by = v_me
    union all select 'club_barns' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.club_barns t where t.owner_id = v_me
    union all select 'contact_optouts' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.contact_optouts t where t.user_id = v_me
    union all select 'corral_groups' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.corral_groups t where t.owner_id = v_me
    union all select 'countertop_tickets' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.countertop_tickets t where t.owner_id = v_me
    union all select 'creator_earnings' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.creator_earnings t where t.creator_id = v_me
    union all select 'crewpay_runs' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.crewpay_runs t where t.owner_id = v_me
    union all select 'crm_subscriptions' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.crm_subscriptions t where t.user_id = v_me
    union all select 'data_fixes' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.data_fixes t where t.reporter = v_me
    union all select 'daysheet_action_cards' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.daysheet_action_cards t where t.owner_id = v_me
    union all select 'daysheet_staff_reminders' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.daysheet_staff_reminders t where t.owner_id = v_me
    union all select 'daysheet_voice_logs' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.daysheet_voice_logs t where t.owner_id = v_me
    union all select 'dealpapers' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.dealpapers t where t.owner_id = v_me
    union all select 'delegates' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.delegates t where t.delegate_id = v_me or t.owner_id = v_me
    union all select 'entries' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.entries t where t.entrant_id = v_me
    union all select 'entry_extras' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.entry_extras t where t.entrant_id = v_me
    union all select 'equipment' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.equipment t where t.created_by = v_me
    union all select 'event_claims' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.event_claims t where t.claimer = v_me
    union all select 'event_reminders' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.event_reminders t where t.user_id = v_me
    union all select 'event_rsvps' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.event_rsvps t where t.user_id = v_me
    union all select 'event_saves' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.event_saves t where t.user_id = v_me
    union all select 'event_staff' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.event_staff t where t.user_id = v_me
    union all select 'event_streams' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.event_streams t where t.created_by = v_me
    union all select 'event_ticket_orders' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.event_ticket_orders t where t.buyer_id = v_me
    union all select 'event_updates' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.event_updates t where t.created_by = v_me
    union all select 'events' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.events t where t.owner_id = v_me
    union all select 'expenses' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.expenses t where t.created_by = v_me
    union all select 'fact_votes' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.fact_votes t where t.voter = v_me
    union all select 'facts' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.facts t where t.created_by = v_me
    union all select 'fan_scores' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.fan_scores t where t.user_id = v_me
    union all select 'fantasy_picks' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.fantasy_picks t where t.user_id = v_me
    union all select 'farmfund_shares' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.farmfund_shares t where t.owner_id = v_me
    union all select 'feed_items' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.feed_items t where t.created_by = v_me
    union all select 'feed_plans' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.feed_plans t where t.created_by = v_me
    union all select 'feed_ticks' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.feed_ticks t where t.done_by = v_me
    union all select 'field_privacy' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.field_privacy t where t.user_id = v_me
    union all select 'fundraiser_donations' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.fundraiser_donations t where t.donor_id = v_me
    union all select 'fundraisers' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.fundraisers t where t.created_by = v_me
    union all select 'goal_logs' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.goal_logs t where t.user_id = v_me
    union all select 'goals' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.goals t where t.user_id = v_me
    union all select 'group_members' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.group_members t where t.user_id = v_me
    union all select 'group_posts' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.group_posts t where t.author = v_me
    union all select 'groups' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.groups t where t.owner_id = v_me
    union all select 'handles' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.handles t where t.owner_id = v_me
    union all select 'haul_posts' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.haul_posts t where t.created_by = v_me
    union all select 'haul_trip_shares' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.haul_trip_shares t where t.user_id = v_me
    union all select 'haulroute_roster' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.haulroute_roster t where t.owner_id = v_me
    union all select 'haulroute_trips' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.haulroute_trips t where t.owner_id = v_me
    union all select 'hayfield_lots' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.hayfield_lots t where t.owner_id = v_me
    union all select 'herdbook_animals' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.herdbook_animals t where t.owner_id = v_me
    union all select 'homestead_places' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.homestead_places t where t.owner_id = v_me
    union all select 'horse_limits' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.horse_limits t where t.user_id = v_me
    union all select 'horse_links' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.horse_links t where t.created_by = v_me
    union all select 'horse_ownership_shares' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.horse_ownership_shares t where t.user_id = v_me
    union all select 'horse_shares' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.horse_shares t where t.user_id = v_me
    union all select 'horse_uses' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.horse_uses t where t.user_id = v_me
    union all select 'horsepages_listings' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.horsepages_listings t where t.owner_id = v_me
    union all select 'inventory_items' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.inventory_items t where t.created_by = v_me
    union all select 'invite_links' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.invite_links t where t.created_by = v_me
    union all select 'invite_share_links' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.invite_share_links t where t.user_id = v_me
    union all select 'invoices' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.invoices t where t.account_id = v_me
    union all select 'job_contacts' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.job_contacts t where t.user_id = v_me
    union all select 'job_posts' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.job_posts t where t.poster_id = v_me
    union all select 'job_reports' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.job_reports t where t.reporter = v_me
    union all select 'lane2_shows' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.lane2_shows t where t.owner_id = v_me
    union all select 'lane3_circle_members' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.lane3_circle_members t where t.owner_id = v_me
    union all select 'learn_affiliate_earnings' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.learn_affiliate_earnings t where t.affiliate_id = v_me
    union all select 'learn_courses' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.learn_courses t where t.author_id = v_me
    union all select 'learn_creator_plans' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.learn_creator_plans t where t.creator_id = v_me
    union all select 'learn_memberships' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.learn_memberships t where t.creator_id = v_me or t.member_id = v_me
    union all select 'learn_patterns' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.learn_patterns t where t.author_id = v_me
    union all select 'learn_prices' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.learn_prices t where t.creator_id = v_me
    union all select 'learn_progress' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.learn_progress t where t.user_id = v_me
    union all select 'learn_purchases' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.learn_purchases t where t.buyer_id = v_me or t.creator_id = v_me
    union all select 'learn_quiz_attempts' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.learn_quiz_attempts t where t.user_id = v_me
    union all select 'learn_videos' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.learn_videos t where t.author_id = v_me
    union all select 'learn_voice_notes' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.learn_voice_notes t where t.coach_id = v_me or t.rider_id = v_me
    union all select 'lent_card_shares' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.lent_card_shares t where t.owner_id = v_me
    union all select 'listing_alerts' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.listing_alerts t where t.owner_id = v_me
    union all select 'listing_feature_orders' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.listing_feature_orders t where t.buyer_id = v_me
    union all select 'listing_inquiries' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.listing_inquiries t where t.buyer_id = v_me
    union all select 'listing_saves' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.listing_saves t where t.user_id = v_me
    union all select 'listings' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.listings t where t.seller_id = v_me
    union all select 'medication_plans' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.medication_plans t where t.created_by = v_me
    union all select 'meet_choices' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.meet_choices t where t.chooser = v_me
    union all select 'meet_profiles' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.meet_profiles t where t.user_id = v_me
    union all select 'member_settings' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.member_settings t where t.user_id = v_me
    union all select 'memberships' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.memberships t where t.owner_id = v_me
    union all select 'mutes' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.mutes t where t.muter = v_me
    union all select 'news_follows' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.news_follows t where t.user_id = v_me
    union all select 'notification_prefs' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.notification_prefs t where t.user_id = v_me
    union all select 'notifications' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.notifications t where t.user_id = v_me
    union all select 'offer_bookings' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.offer_bookings t where t.booker_id = v_me
    union all select 'org_members' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.org_members t where t.user_id = v_me
    union all select 'ownership_change_lines' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.ownership_change_lines t where t.party_user_id = v_me
    union all select 'ownership_changes' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.ownership_changes t where t.created_by = v_me
    union all select 'page_claims' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.page_claims t where t.claimant = v_me
    union all select 'papertrail_csv_maps' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.papertrail_csv_maps t where t.owner_id = v_me
    union all select 'papertrail_formats' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.papertrail_formats t where t.owner_id = v_me
    union all select 'papertrail_media_jobs' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.papertrail_media_jobs t where t.owner_id = v_me
    union all select 'papertrail_second_checks' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.papertrail_second_checks t where t.owner_id = v_me
    union all select 'papertrail_upload_fields' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.papertrail_upload_fields t where t.owner_id = v_me
    union all select 'pay_accounts' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.pay_accounts t where t.owner_id = v_me
    union all select 'pay_intents' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.pay_intents t where t.owner_id = v_me
    union all select 'pedigree_notes' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.pedigree_notes t where t.author_id = v_me
    union all select 'place_assignments' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.place_assignments t where t.created_by = v_me
    union all select 'plan_grants' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.plan_grants t where t.user_id = v_me
    union all select 'planned_crosses' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.planned_crosses t where t.owner_id = v_me
    union all select 'post_reactions' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.post_reactions t where t.user_id = v_me
    union all select 'proactive_greetings' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.proactive_greetings t where t.user_id = v_me
    union all select 'proactive_nudges' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.proactive_nudges t where t.user_id = v_me
    union all select 'proactive_opt_in' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.proactive_opt_in t where t.user_id = v_me
    union all select 'producer_applications' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.producer_applications t where t.user_id = v_me
    union all select 'program_enrollments' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.program_enrollments t where t.created_by = v_me
    union all select 'provider_horses' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.provider_horses t where t.created_by = v_me
    union all select 'providers' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.providers t where t.created_by = v_me
    union all select 'race_cards' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.race_cards t where t.created_by = v_me
    union all select 'race_picks' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.race_picks t where t.user_id = v_me
    union all select 'ranchsky_notes' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.ranchsky_notes t where t.owner_id = v_me
    union all select 'ranchwatch_alerts' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.ranchwatch_alerts t where t.owner_id = v_me
    union all select 'record_files' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.record_files t where t.owner_id = v_me
    union all select 'record_links' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.record_links t where t.owner_id = v_me
    union all select 'record_votes' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.record_votes t where t.voter = v_me
    union all select 'refunds' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.refunds t where t.account_id = v_me
    union all select 'registry_claims' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.registry_claims t where t.claimant = v_me
    union all select 'registry_links' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.registry_links t where t.user_id = v_me
    union all select 'rehoming_enquiries' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.rehoming_enquiries t where t.sender_id = v_me
    union all select 'rehoming_listings' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.rehoming_listings t where t.owner_id = v_me
    union all select 'result_column_maps' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.result_column_maps t where t.owner_id = v_me
    union all select 'result_uploads' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.result_uploads t where t.uploaded_by = v_me
    union all select 'rider_claims' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.rider_claims t where t.claimer = v_me
    union all select 'rider_goals' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.rider_goals t where t.user_id = v_me
    union all select 'safehaven_cases' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.safehaven_cases t where t.owner_id = v_me
    union all select 'sale_events' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.sale_events t where t.account_id = v_me
    union all select 'sale_notes' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.sale_notes t where t.owner_id = v_me
    union all select 'sales_leads' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.sales_leads t where t.created_by = v_me
    union all select 'saved_alerts' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.saved_alerts t where t.owner_id = v_me
    union all select 'saved_patterns' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.saved_patterns t where t.owner_id = v_me
    union all select 'seller_reviews' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.seller_reviews t where t.reviewer_id = v_me
    union all select 'service_requests' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.service_requests t where t.user_id = v_me
    union all select 'setup_progress' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.setup_progress t where t.user_id = v_me
    union all select 'share_links' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.share_links t where t.created_by = v_me
    union all select 'show_day_plans' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.show_day_plans t where t.owner_id = v_me
    union all select 'sport_result_uploads' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.sport_result_uploads t where t.submitted_by = v_me
    union all select 'stablebook_dna_orders' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.stablebook_dna_orders t where t.owner_id = v_me
    union all select 'stablebook_dna_prices' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.stablebook_dna_prices t where t.owner_id = v_me
    union all select 'stablebook_owner_history' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.stablebook_owner_history t where t.owner_id = v_me
    union all select 'stablebook_profiles' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.stablebook_profiles t where t.owner_id = v_me
    union all select 'stablebook_share_rows' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.stablebook_share_rows t where t.owner_id = v_me
    union all select 'stablecover_policies' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.stablecover_policies t where t.owner_id = v_me
    union all select 'stall_bookings' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.stall_bookings t where t.owner_id = v_me
    union all select 'stallion_semen_log' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.stallion_semen_log t where t.owner_id = v_me
    union all select 'stallionrow_breedings' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.stallionrow_breedings t where t.owner_id = v_me
    union all select 'stallionrow_public_pages' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.stallionrow_public_pages t where t.owner_id = v_me
    union all select 'stallionrow_tanks' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.stallionrow_tanks t where t.owner_id = v_me
    union all select 'stock_animals' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.stock_animals t where t.owner_id = v_me
    union all select 'stock_health_notes' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.stock_health_notes t where t.owner_id = v_me
    union all select 'stock_use_log' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.stock_use_log t where t.owner_id = v_me
    union all select 'subscriptions' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.subscriptions t where t.account_id = v_me
    union all select 'team_join_requests' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.team_join_requests t where t.user_id = v_me
    union all select 'team_seats' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.team_seats t where t.user_id = v_me
    union all select 'time_entries' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.time_entries t where t.user_id = v_me
    union all select 'tradingpost_leads' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.tradingpost_leads t where t.owner_id = v_me
    union all select 'training_logs' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.training_logs t where t.rider_id = v_me
    union all select 'training_plans' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.training_plans t where t.user_id = v_me
    union all select 'travel_stop_stays' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.travel_stop_stays t where t.user_id = v_me
    union all select 'travel_stops' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.travel_stops t where t.created_by = v_me
    union all select 'trips' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.trips t where t.created_by = v_me
    union all select 'turnout_groups' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.turnout_groups t where t.created_by = v_me
    union all select 'upload_shares' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.upload_shares t where t.owner_id = v_me or t.shared_with = v_me
    union all select 'uploads' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.uploads t where t.owner_id = v_me
    union all select 'user_ai_context' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.user_ai_context t where t.user_id = v_me
    union all select 'user_shell_pins' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.user_shell_pins t where t.user_id = v_me
    union all select 'vetvault_access_grants' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.vetvault_access_grants t where t.owner_id = v_me
    union all select 'vetvault_paid_toggles' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.vetvault_paid_toggles t where t.owner_id = v_me
    union all select 'vetvault_records' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.vetvault_records t where t.owner_id = v_me
    union all select 'video_comments' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.video_comments t where t.author_id = v_me
    union all select 'video_shares' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.video_shares t where t.coach_id = v_me or t.owner_id = v_me
    union all select 'volunteer_shifts' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.volunteer_shifts t where t.volunteer_id = v_me
    union all select 'waiver_forms' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.waiver_forms t where t.created_by = v_me
    union all select 'waiver_signatures' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.waiver_signatures t where t.signer_user_id = v_me
    union all select 'watches' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.watches t where t.owner_id = v_me
    union all select 'yallsify_sites' as part, jsonb_agg(to_jsonb(t) - v_hide) as rows from horsegpt.yallsify_sites t where t.owner_id = v_me
    union all select 'ai_memory', jsonb_agg(to_jsonb(t) - v_hide) from horsegpt_lockbox.memory_items t where t.link_id = v_link
    union all select 'private_projects', jsonb_agg(to_jsonb(t) - v_hide) from horsegpt_lockbox.projects t where t.link_id = v_link
    union all select 'consents', jsonb_agg(to_jsonb(t) - v_hide) from horsegpt_lockbox.consent_records t where t.link_id = v_link
    union all select 'private_settings', jsonb_agg(to_jsonb(t) - v_hide) from horsegpt_lockbox.user_settings t where t.link_id = v_link
    union all select 'chat_files', jsonb_agg(to_jsonb(t) - v_hide) from horsegpt_lockbox.chat_documents t where t.link_id = v_link
    union all select 'emergency_contacts', jsonb_agg(to_jsonb(t) - v_hide) from horsegpt_lockbox.emergency_contacts t where t.user_id = v_me
    union all select 'safety_checkins', jsonb_agg(to_jsonb(t) - v_hide) from horsegpt_lockbox.safety_checkins t where t.user_id = v_me
    union all select 'tax_w9', jsonb_agg(to_jsonb(t) - v_hide) from horsegpt_lockbox.tax_w9 t where t.user_id = v_me
    union all select 'tax_w8', jsonb_agg(to_jsonb(t) - v_hide) from horsegpt_lockbox.tax_w8 t where t.user_id = v_me) p
   where p.rows is not null);
end $$;
revoke all on function horsegpt.my_records_export() from public, anon, authenticated;
grant execute on function horsegpt.my_records_export() to authenticated;
