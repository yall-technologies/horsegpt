-- What the business and club apps keep about a member, for "Download my data" (business_my_data).
-- The lines these apps add to shared functions (the horse merge and the download) are in 20261227090000, with every other app's. Changes no saved row.
-- Undo: web/supabase/undo/UNDO_20261227060900_horsegpt_business_joined.sql

-- What a member keeps in the business and club apps, and a family's own club records.
create or replace function horsegpt.business_my_data() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid());
begin
  if v_me is null then return '{}'; end if;
  return jsonb_build_object(
    'page_offers', coalesce((select jsonb_agg(to_jsonb(x) - 'created_by') from horsegpt.page_offers x where x.page_id in (select p.id from horsegpt.profiles p where p.owner_id = v_me)), '[]'),
    'offers_i_saved', coalesce((select jsonb_agg(to_jsonb(x) - 'user_id' - 'marked_by') from horsegpt.page_offer_uses x where x.user_id = v_me), '[]'),
    'questions_i_asked', coalesce((select jsonb_agg(to_jsonb(x) - 'user_id' - 'answered_by') from horsegpt.business_ai_questions x where x.user_id = v_me), '[]'),
    'page_print_kits', coalesce((select jsonb_agg(to_jsonb(x)) from horsegpt.studio_promo_kits x where x.business_id in (select p.id from horsegpt.profiles p where p.owner_id = v_me)), '[]'),
    'contact_list', coalesce((select jsonb_agg(to_jsonb(x) - 'member_id' - 'created_by' || jsonb_build_object('name', coalesce(x.name, horsegpt.safe_name(x.member_id)))) from horsegpt.crm_people x where x.page_id in (select p.id from horsegpt.profiles p where p.owner_id = v_me)), '[]'),
    'contact_list_notes', coalesce((select jsonb_agg(to_jsonb(x) - 'created_by') from horsegpt.crm_notes x where x.page_id in (select p.id from horsegpt.profiles p where p.owner_id = v_me)), '[]'),
    'pro_office', coalesce((select jsonb_agg(to_jsonb(x)) from horsegpt.pro_desks x where x.page_id in (select p.id from horsegpt.profiles p where p.owner_id = v_me)), '[]'),
    'pro_horses', coalesce((select jsonb_agg(to_jsonb(x) - 'created_by') from horsegpt.pro_horses x where x.page_id in (select p.id from horsegpt.profiles p where p.owner_id = v_me)), '[]'),
    'pro_stops', coalesce((select jsonb_agg(to_jsonb(x) - 'created_by') from horsegpt.pro_stops x where x.page_id in (select p.id from horsegpt.profiles p where p.owner_id = v_me)), '[]'),
    'pro_visits', coalesce((select jsonb_agg(to_jsonb(x) - 'created_by') from horsegpt.pro_visits x where x.page_id in (select p.id from horsegpt.profiles p where p.owner_id = v_me)), '[]'),
    'pro_papers', coalesce((select jsonb_agg(to_jsonb(x) - 'created_by') from horsegpt.pro_papers x where x.page_id in (select p.id from horsegpt.profiles p where p.owner_id = v_me)), '[]'),
    'pro_stock', coalesce((select jsonb_agg(to_jsonb(x) - 'created_by') from horsegpt.pro_stock x where x.page_id in (select p.id from horsegpt.profiles p where p.owner_id = v_me)), '[]'),
    'pro_stock_log', coalesce((select jsonb_agg(to_jsonb(x) - 'by_user') from horsegpt.pro_stock_moves x where x.page_id in (select p.id from horsegpt.profiles p where p.owner_id = v_me)), '[]'),
    'pro_record_answers', coalesce((select jsonb_agg(to_jsonb(x) - 'owner_id') from horsegpt.pro_consents x where x.owner_id = v_me), '[]'))
  || jsonb_build_object(
    'club_offices', coalesce((select jsonb_agg(to_jsonb(x)) from horsegpt.club_offices x where x.group_id in (select g.id from horsegpt.groups g where g.owner_id = v_me)), '[]'),
    'club_riders', coalesce((select jsonb_agg(to_jsonb(x) - 'member_id' - 'guardian_id') from horsegpt.club_riders x where x.id in (select horsegpt.my_club_riders())), '[]'),
    'club_offices_held', coalesce((select jsonb_agg(to_jsonb(x) - 'member_id') from horsegpt.club_officers x where (x.member_id = v_me or x.rider_id in (select horsegpt.my_club_riders()))), '[]'),
    'club_meetings', coalesce((select jsonb_agg(to_jsonb(x) - 'created_by') from horsegpt.club_meetings x where x.created_by = v_me), '[]'),
    'club_meeting_answers', coalesce((select jsonb_agg(to_jsonb(x)) from horsegpt.club_marks x where x.rider_id in (select horsegpt.my_club_riders())), '[]'),
    'club_dues', coalesce((select jsonb_agg(to_jsonb(x)) from horsegpt.club_dues x where x.rider_id in (select horsegpt.my_club_riders())), '[]'),
    'club_record_books', coalesce((select jsonb_agg(to_jsonb(x) - 'signed_by') from horsegpt.club_projects x where x.rider_id in (select horsegpt.my_club_riders())), '[]'),
    'club_record_lines', coalesce((select jsonb_agg(to_jsonb(x) - 'checked_by' - 'created_by') from horsegpt.club_entries x where x.rider_id in (select horsegpt.my_club_riders())), '[]'),
    'club_camps', coalesce((select jsonb_agg(to_jsonb(x) - 'created_by') from horsegpt.club_camps x where x.created_by = v_me), '[]'),
    'club_camp_places', coalesce((select jsonb_agg(to_jsonb(x) - 'asked_by') from horsegpt.club_camp_riders x where x.rider_id in (select horsegpt.my_club_riders())), '[]'),
    'club_health_forms', coalesce((select jsonb_agg(to_jsonb(x) - 'filled_by') from horsegpt.club_health x where x.rider_id in (select horsegpt.my_club_riders())), '[]'),
    'club_pickup_people', coalesce((select jsonb_agg(to_jsonb(x) - 'added_by') from horsegpt.club_pickups x where x.rider_id in (select horsegpt.my_club_riders())), '[]'),
    'club_updates', coalesce((select jsonb_agg(to_jsonb(x) - 'written_by') from horsegpt.club_updates x where x.written_by = v_me), '[]'),
    'websites', coalesce((select jsonb_agg(to_jsonb(x) - 'owner_id' - 'domain_key') from horsegpt.yallsify_sites x where (x.page_id in (select p.id from horsegpt.profiles p where p.owner_id = v_me) or (x.page_id is null and x.owner_id = v_me))), '[]'),
    'website_messages', coalesce((select jsonb_agg(to_jsonb(x) - 'visitor') from horsegpt.site_leads x where x.page_id in (select p.id from horsegpt.profiles p where p.owner_id = v_me)), '[]'),
    'website_news', coalesce((select jsonb_agg(to_jsonb(x) - 'created_by') from horsegpt.site_news x where x.page_id in (select p.id from horsegpt.profiles p where p.owner_id = v_me)), '[]'),
    'website_visits', coalesce((select jsonb_agg(to_jsonb(x)) from horsegpt.site_visits x where x.page_id in (select p.id from horsegpt.profiles p where p.owner_id = v_me)), '[]'));
end $$;
revoke all on function horsegpt.business_my_data() from public, anon, authenticated;
