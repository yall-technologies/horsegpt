-- Limits that were fixed inside the database code are Admin settings now. Every starting number is the one members have today.
-- Follows a day (follow_daily_limit) was in Admin already, and nothing read it.

insert into horsegpt.system_settings (key, value, is_public, owner_only, description, value_kind, min_value, max_value, max_length, nullable, label, category, unit) values
  ('ai_calls_per_minute', '120'::jsonb, false, true, 'How many AI calls one member can make in a minute.', 'integer', 1, 10000, null, false, 'AI calls a minute', 'AI', 'calls'),
  ('answer_reports_per_day', '10'::jsonb, false, true, 'How many AI answers one member can report in 24 hours.', 'integer', 1, 1000, null, false, 'AI answer reports a day', 'AI safety', 'reports'),
  ('reports_per_day', '10'::jsonb, false, true, 'How many posts, people or pages one member can report in 24 hours.', 'integer', 1, 1000, null, false, 'Reports a day', 'Daily limits', 'reports'),
  ('barn_announcements_per_day', '20'::jsonb, false, true, 'How many barn announcements one member can send in 24 hours.', 'integer', 1, 1000, null, false, 'Barn announcements a day', 'Daily limits', 'announcements'),
  ('booking_offers_max', '50'::jsonb, false, true, 'How many bookable things one member can have.', 'integer', 1, 5000, null, false, 'Things to book', 'Limits', 'things'),
  ('booking_requests_per_day', '20'::jsonb, false, true, 'How many bookings one member can ask for in 24 hours.', 'integer', 1, 1000, null, false, 'Bookings a day', 'Daily limits', 'bookings'),
  ('business_enquiries_per_day', '5'::jsonb, false, true, 'How many business plan questions one member can send in 24 hours.', 'integer', 1, 1000, null, false, 'Business plan questions a day', 'Daily limits', 'questions'),
  ('business_links_per_day', '50'::jsonb, false, true, 'How many business links one member can add in 24 hours.', 'integer', 1, 5000, null, false, 'Business links a day', 'Daily limits', 'links'),
  ('calendar_feeds_max', '10'::jsonb, false, true, 'How many calendar links one member can have on.', 'integer', 1, 200, null, false, 'Calendar links', 'Limits', 'links'),
  ('care_invites_per_day', '50'::jsonb, false, true, 'How many vets, farriers and helpers one member can invite in 24 hours.', 'integer', 1, 1000, null, false, 'Care team invites a day', 'Daily limits', 'invites'),
  ('private_messages_per_day', '100'::jsonb, false, true, 'How many private messages one member can send in 24 hours.', 'integer', 1, 10000, null, false, 'Private messages a day', 'Messages', 'messages'),
  ('chat_documents_max', '1000'::jsonb, false, true, 'How many chat documents one member can keep.', 'integer', 1, 100000, null, false, 'Saved chat documents', 'Limits', 'documents'),
  ('gift_tries_per_hour', '20'::jsonb, false, true, 'How many times one member can start a gift in one hour.', 'integer', 1, 1000, null, false, 'Gift tries an hour', 'Limits', 'tries'),
  ('emergency_contacts_max', '10'::jsonb, false, true, 'How many emergency contacts one member can have.', 'integer', 1, 200, null, false, 'Emergency contacts', 'Limits', 'contacts'),
  ('event_claims_per_day', '10'::jsonb, false, true, 'How many events one member can claim in 24 hours.', 'integer', 1, 1000, null, false, 'Event claims a day', 'Daily limits', 'claims'),
  ('fan_scores_per_day', '500'::jsonb, false, true, 'How many fan scores one member can give in 24 hours.', 'integer', 1, 10000, null, false, 'Fan scores a day', 'Daily limits', 'scores'),
  ('featured_ad_orders_per_day', '10'::jsonb, false, true, 'How many featured ad orders one member can start in 24 hours.', 'integer', 1, 1000, null, false, 'Featured ad orders a day', 'Daily limits', 'orders'),
  ('goals_max', '100'::jsonb, false, true, 'How many open goals a member can have when copying one.', 'integer', 1, 5000, null, false, 'Goals', 'Limits', 'riding-training'),
  ('new_groups_per_day', '5'::jsonb, false, true, 'How many groups one member can start in 24 hours.', 'integer', 1, 1000, null, false, 'New groups a day', 'Daily limits', 'groups'),
  ('group_invites_per_day', '100'::jsonb, false, true, 'How many people one member can invite to groups in 24 hours.', 'integer', 1, 5000, null, false, 'Group invites a day', 'Daily limits', 'invites'),
  ('group_join_requests_per_day', '20'::jsonb, false, true, 'How many groups one member can ask to join in 24 hours.', 'integer', 1, 1000, null, false, 'Requests to join groups a day', 'Daily limits', 'requests'),
  ('data_fixes_per_day', '20'::jsonb, false, true, 'How many record fixes one member can send in 24 hours.', 'integer', 1, 1000, null, false, 'Record fixes a day', 'Daily limits', 'fixes'),
  ('new_events_per_day', '20'::jsonb, false, true, 'How many events one member can add in 24 hours.', 'integer', 1, 1000, null, false, 'New events a day', 'Daily limits', 'events-entries'),
  ('hauling_posts_per_day', '20'::jsonb, false, true, 'How many hauling posts one member can put up in 24 hours.', 'integer', 1, 1000, null, false, 'Hauling posts a day', 'Daily limits', 'posts'),
  ('new_ads_per_day', '20'::jsonb, false, true, 'How many ads one member can put up in 24 hours.', 'integer', 1, 1000, null, false, 'New ads a day', 'Daily limits', 'ads'),
  ('saved_alerts_max', '50'::jsonb, false, true, 'How many saved alerts one member can have.', 'integer', 1, 1000, null, false, 'Saved alerts', 'Limits', 'alerts'),
  ('travel_stops_per_day', '20'::jsonb, false, true, 'How many travel stops one member can add in 24 hours.', 'integer', 1, 1000, null, false, 'Travel stops a day', 'Daily limits', 'stops'),
  ('map_pins_max', '80'::jsonb, false, true, 'How many pins one event map can have.', 'integer', 1, 1000, null, false, 'Pins on a venue map', 'Limits', 'pins'),
  ('video_shares_per_day', '30'::jsonb, false, true, 'How many videos one member can send to a coach in 24 hours.', 'integer', 1, 1000, null, false, 'Videos sent to a coach a day', 'Daily limits', 'videos'),
  ('children_per_parent_max', '10'::jsonb, false, true, 'How many children one parent can add.', 'integer', 1, 100, null, false, 'Children on one parent', 'Limits', 'children'),
  ('learn_items_per_day', '20'::jsonb, false, true, 'How many courses, patterns or videos, each kind counted alone, one member can add in 24 hours.', 'integer', 1, 1000, null, false, 'New Learn items a day', 'Learn', 'items'),
  ('course_lessons_max', '60'::jsonb, false, true, 'How many lessons one course can have.', 'integer', 1, 1000, null, false, 'Lessons in one course', 'Learn', 'lessons'),
  ('new_lessons_per_day', '60'::jsonb, false, true, 'How many lessons one member can add in 24 hours.', 'integer', 1, 1000, null, false, 'New lessons a day', 'Learn', 'lessons'),
  ('learn_purchase_tries_per_hour', '20'::jsonb, false, true, 'How many times one member can start a Learn purchase in one hour.', 'integer', 1, 1000, null, false, 'Learn purchase tries an hour', 'Learn', 'tries'),
  ('quiz_questions_per_day', '100'::jsonb, false, true, 'How many quiz questions one member can add in 24 hours.', 'integer', 1, 5000, null, false, 'New quiz questions a day', 'Learn', 'questions'),
  ('questions_per_quiz_max', '20'::jsonb, false, true, 'How many questions one quiz can have.', 'integer', 1, 500, null, false, 'Questions in one quiz', 'Learn', 'questions'),
  ('quiz_tries_per_day', '300'::jsonb, false, true, 'How many quizzes one member can hand in in 24 hours.', 'integer', 1, 10000, null, false, 'Quiz tries a day', 'Learn', 'tries'),
  ('voice_notes_per_day', '50'::jsonb, false, true, 'How many voice notes one coach can send in 24 hours.', 'integer', 1, 5000, null, false, 'Coach voice notes a day', 'Learn', 'notes'),
  ('seller_messages_per_day', '20'::jsonb, false, true, 'How many sellers one member can write to in 24 hours.', 'integer', 1, 1000, null, false, 'Messages to sellers a day', 'Daily limits', 'messages'),
  ('meet_choices_per_day', '200'::jsonb, false, true, 'How many Meet choices one member can make in 24 hours.', 'integer', 1, 10000, null, false, 'Meet choices a day', 'Daily limits', 'choices'),
  ('ai_memories_max', '200'::jsonb, false, true, 'How many things the AI can remember for one member.', 'integer', 1, 10000, null, false, 'Things the AI remembers', 'Limits', 'items'),
  ('new_pages_per_day', '20'::jsonb, false, true, 'How many pages one member can make in 24 hours.', 'integer', 1, 1000, null, false, 'New pages a day', 'Daily limits', 'pages'),
  ('new_horses_per_day', '50'::jsonb, false, true, 'How many horses one member can add in 24 hours.', 'integer', 1, 5000, null, false, 'New horses a day', 'Daily limits', 'horses'),
  ('posts_per_day', '30'::jsonb, false, true, 'How many posts one member can put up in 24 hours.', 'integer', 1, 1000, null, false, 'Posts a day', 'Social', 'posts'),
  ('comments_per_day', '100'::jsonb, false, true, 'How many comments one member can write in 24 hours.', 'integer', 1, 10000, null, false, 'Comments a day', 'Social', 'comments'),
  ('bids_per_hour', '60'::jsonb, false, true, 'How many bids one member can place in one hour.', 'integer', 1, 5000, null, false, 'Bids an hour', 'Limits', 'bids'),
  ('chat_projects_max', '200'::jsonb, false, true, 'How many chat projects one member can have.', 'integer', 1, 10000, null, false, 'Chat projects', 'Limits', 'projects'),
  ('record_votes_per_day', '30'::jsonb, false, true, 'How many votes on records one member can cast in 24 hours.', 'integer', 1, 1000, null, false, 'Record votes a day', 'Daily limits', 'votes'),
  ('rehoming_messages_per_day', '30'::jsonb, false, true, 'How many messages about horses that need a home one member can send in 24 hours.', 'integer', 1, 1000, null, false, 'Rehoming messages a day', 'Daily limits', 'messages'),
  ('service_share_invites_per_day', '25'::jsonb, false, true, 'How many people one member can invite to a shared service in 24 hours.', 'integer', 1, 1000, null, false, 'Shared service invites a day', 'Invites', 'invites'),
  ('chat_links_per_day', '50'::jsonb, false, true, 'How many chat links one member can make in 24 hours.', 'integer', 1, 1000, null, false, 'Shared chat links a day', 'Daily limits', 'links'),
  ('typed_results_per_day', '50'::jsonb, false, true, 'How many results one member can type in in 24 hours.', 'integer', 1, 5000, null, false, 'Typed results a day', 'Daily limits', 'results'),
  ('stallion_bookings_per_day', '20'::jsonb, false, true, 'How many stallion bookings one member can ask for in 24 hours.', 'integer', 1, 1000, null, false, 'Stallion booking requests a day', 'Breeding', 'requests'),
  ('support_questions_per_day', '10'::jsonb, false, true, 'How many support questions one member can send in 24 hours.', 'integer', 1, 1000, null, false, 'Support questions a day', 'Support', 'questions'),
  ('team_join_requests_per_day', '20'::jsonb, false, true, 'How many teams one member can ask to join in 24 hours.', 'integer', 1, 1000, null, false, 'Requests to join teams a day', 'Daily limits', 'requests'),
  ('page_claims_per_day', '5'::jsonb, false, true, 'How many pages one member can claim in 24 hours.', 'integer', 1, 1000, null, false, 'Page claims a day', 'Daily limits', 'claims'),
  ('registry_claims_per_day', '5'::jsonb, false, true, 'How many registry records one member can claim in 24 hours.', 'integer', 1, 1000, null, false, 'Registry claims a day', 'Daily limits', 'claims'),
  ('invites_per_day', '25'::jsonb, false, true, 'How many invites one member can make in 24 hours, email and phone together.', 'integer', 1, 5000, null, false, 'Invites a day', 'Invites', 'invites'),
  ('typed_facts_per_day', '500'::jsonb, false, true, 'How many facts one member can add in 24 hours.', 'integer', 1, 10000, null, false, 'Typed facts a day', 'Daily limits', 'facts'),
  ('record_disputes_per_day', '20'::jsonb, false, true, 'How many records one member can say are wrong in 24 hours.', 'integer', 1, 1000, null, false, 'Record corrections a day', 'Daily limits', 'corrections'),
  ('job_posts_per_day', '5'::jsonb, false, true, 'How many jobs one member can post in 24 hours.', 'integer', 1, 1000, null, false, 'Job posts a day', 'Daily limits', 'posts'),
  ('research_requests_per_day', '20'::jsonb, false, true, 'How many research requests one member can send in 24 hours.', 'integer', 1, 1000, null, false, 'Research requests a day', 'Daily limits', 'requests'),
  ('service_requests_per_day', '5'::jsonb, false, true, 'How many service requests one member can send in 24 hours.', 'integer', 1, 1000, null, false, 'Service requests a day', 'Daily limits', 'requests'),
  ('legal_requests_per_day', '5'::jsonb, false, true, 'How many privacy, copyright or correction requests one email address can send in 24 hours.', 'integer', 1, 1000, null, false, 'Legal requests a day', 'Daily limits', 'requests'),
  ('support_replies_per_day', '50'::jsonb, false, true, 'How many replies one member can send to support in 24 hours.', 'integer', 1, 1000, null, false, 'Support replies a day', 'Support', 'replies'),
  ('upload_rereads_per_day', '20'::jsonb, false, true, 'How many times one member can ask for a file to be read again in 24 hours.', 'integer', 1, 1000, null, false, 'Second reads a day', 'Uploads', 'reads'),
  ('upload_links_per_day', '50'::jsonb, false, true, 'How many file links one member can make in 24 hours.', 'integer', 1, 1000, null, false, 'File links a day', 'Uploads', 'links')
on conflict (key) do nothing;
insert into horsegpt.setting_definitions (key, app_id, category, value_type, bounds_json, unit, label, help_text, risk_level)
select s.key, a.app, s.category, s.value_kind, jsonb_build_object('min', s.min_value, 'max', s.max_value), s.unit, s.label, s.description, 'low'
  from horsegpt.system_settings s join (values
    ('ai_calls_per_minute', 'chat-ai'),
    ('answer_reports_per_day', 'chat-ai'),
    ('reports_per_day', 'trust-safety'),
    ('barn_announcements_per_day', 'barn-manager'),
    ('booking_offers_max', 'stablebook'),
    ('booking_requests_per_day', 'stablebook'),
    ('business_enquiries_per_day', 'plans-billing'),
    ('business_links_per_day', 'business-studio'),
    ('calendar_feeds_max', 'today-reminders'),
    ('care_invites_per_day', 'horse-health'),
    ('private_messages_per_day', 'messages'),
    ('chat_documents_max', 'chat-ai'),
    ('gift_tries_per_hour', 'clubs'),
    ('emergency_contacts_max', 'my-horses'),
    ('event_claims_per_day', 'events-entries'),
    ('fan_scores_per_day', 'events-entries'),
    ('featured_ad_orders_per_day', 'marketplace'),
    ('goals_max', 'riding-training'),
    ('new_groups_per_day', 'clubs'),
    ('group_invites_per_day', 'clubs'),
    ('group_join_requests_per_day', 'clubs'),
    ('data_fixes_per_day', 'results-standings'),
    ('new_events_per_day', 'events-entries'),
    ('hauling_posts_per_day', 'travel-hauling'),
    ('new_ads_per_day', 'marketplace'),
    ('saved_alerts_max', 'marketplace'),
    ('travel_stops_per_day', 'travel-hauling'),
    ('map_pins_max', 'events-entries'),
    ('video_shares_per_day', 'video-ai'),
    ('children_per_parent_max', 'accounts-signin'),
    ('learn_items_per_day', 'learn'),
    ('course_lessons_max', 'learn'),
    ('new_lessons_per_day', 'learn'),
    ('learn_purchase_tries_per_hour', 'learn'),
    ('quiz_questions_per_day', 'learn'),
    ('questions_per_quiz_max', 'learn'),
    ('quiz_tries_per_day', 'learn'),
    ('voice_notes_per_day', 'learn'),
    ('seller_messages_per_day', 'marketplace'),
    ('meet_choices_per_day', 'social-feed'),
    ('ai_memories_max', 'chat-ai'),
    ('new_pages_per_day', 'horsepages'),
    ('new_horses_per_day', 'my-horses'),
    ('posts_per_day', 'social-feed'),
    ('comments_per_day', 'social-feed'),
    ('bids_per_hour', 'marketplace'),
    ('chat_projects_max', 'chat-ai'),
    ('record_votes_per_day', 'results-standings'),
    ('rehoming_messages_per_day', 'clubs'),
    ('service_share_invites_per_day', 'invites-affiliates'),
    ('chat_links_per_day', 'chat-ai'),
    ('typed_results_per_day', 'results-standings'),
    ('stallion_bookings_per_day', 'breeding-stallions'),
    ('support_questions_per_day', 'admin-support'),
    ('team_join_requests_per_day', 'clubs'),
    ('page_claims_per_day', 'horsepages'),
    ('registry_claims_per_day', 'horsepages'),
    ('invites_per_day', 'invites-affiliates'),
    ('typed_facts_per_day', 'results-standings'),
    ('record_disputes_per_day', 'results-standings'),
    ('job_posts_per_day', 'directory-services'),
    ('research_requests_per_day', 'chat-ai'),
    ('service_requests_per_day', 'directory-services'),
    ('legal_requests_per_day', 'trust-safety'),
    ('support_replies_per_day', 'admin-support'),
    ('upload_rereads_per_day', 'uploads-documents'),
    ('upload_links_per_day', 'uploads-documents')) a(key, app) on a.key = s.key
on conflict (key) do nothing;

-- The ad rule runs as the seller, who can't read settings, so this one number has its own reader.
create function horsegpt.new_ads_per_day() returns integer
language sql stable security definer set search_path = '' as $$ select horsegpt.setting_int('new_ads_per_day', 20); $$;
revoke all on function horsegpt.new_ads_per_day() from public, anon;
grant execute on function horsegpt.new_ads_per_day() to authenticated, service_role;

CREATE OR REPLACE FUNCTION horsegpt.ai_usage_log(p_job text, p_provider text, p_model text, p_input_tokens integer, p_output_tokens integer, p_cost_usd numeric, p_outcome text DEFAULT 'ok'::text, p_ms integer DEFAULT NULL::integer, p_conversation uuid DEFAULT NULL::uuid, p_message uuid DEFAULT NULL::uuid)
 RETURNS bigint
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_me uuid := (select auth.uid()); v_id bigint; v_max numeric; v_state text; v_period text := to_char(now() at time zone 'utc', 'YYYY-MM');
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  if (select count(*) from horsegpt.ai_usage u where u.user_id = v_me and u.created_at > now() - interval '1 minute') >= horsegpt.setting_int('ai_calls_per_minute', 120) then
    raise exception 'HG_RATE_LIMIT: too many AI calls' using errcode = '54000';
  end if;
  select j.max_cost_usd into v_max from horsegpt.ai_jobs j where j.job = p_job;
  insert into horsegpt.ai_usage (user_id, plan_code, conversation_id, message_id, job, provider, model, input_tokens,
                                 output_tokens, cost_usd, outcome, ms)
  values (v_me, horsegpt.plan_of(v_me), p_conversation, p_message, left(p_job, 30), left(p_provider, 30), left(p_model, 120),
          greatest(coalesce(p_input_tokens, 0), 0), greatest(coalesce(p_output_tokens, 0), 0),
          least(greatest(coalesce(p_cost_usd, 0), 0), coalesce(v_max, greatest(coalesce(p_cost_usd, 0), 0))),
          coalesce(p_outcome, 'ok'), p_ms)
  returning id into v_id;
  v_state := horsegpt.ai_budget_state();
  if v_state = 'busy' then
    insert into horsegpt.ai_alerts (kind, period, message)
    values ('cap_reached', v_period, 'The monthly AI cap is reached. Everyone now sees "HorseGPT is busy, try again later".')
    on conflict (kind, period) do nothing;
  elsif v_state = 'free_stopped' then
    insert into horsegpt.ai_alerts (kind, period, message)
    values ('free_share_reached', v_period, 'The free plan''s share of the monthly AI cap is used up; free questions are paused.')
    on conflict (kind, period) do nothing;
  end if;
  return v_id;
end $function$;

CREATE OR REPLACE FUNCTION horsegpt.answer_report_create(p_message uuid, p_note text DEFAULT NULL::text, p_consent boolean DEFAULT false)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_me uuid := (select auth.uid()); m horsegpt_lockbox.messages%rowtype; v_q text; v_id uuid;
begin
  if not coalesce(p_consent, false) then
    raise exception 'HG_CONSENT: say yes to sending a copy of the question and answer first' using errcode = '22023';
  end if;
  select * into m from horsegpt_lockbox.messages x where x.id = p_message and x.role = 'assistant';
  if not found or horsegpt_lockbox.conv_access(m.conversation_id) is null then
    raise exception 'Message not found' using errcode = '42501';
  end if;
  if (select count(*) from horsegpt.answer_reports r where r.reporter = v_me and r.created_at > now() - interval '1 day') >= horsegpt.setting_int('answer_reports_per_day', 10) then
    raise exception 'HG_REPORT_LIMIT: % reports a day; try again tomorrow', horsegpt.setting_int('answer_reports_per_day', 10) using errcode = '54000';
  end if;
  select x.content into v_q from horsegpt_lockbox.messages x
   where x.conversation_id = m.conversation_id and x.role = 'user' and x.created_at <= m.created_at
   order by x.created_at desc limit 1;
  insert into horsegpt.answer_reports (reporter, message_id, question, answer, citations, model, job, note, consent_at)
  values (v_me, p_message, v_q, m.content, m.citations, m.model, m.job, nullif(left(btrim(coalesce(p_note, '')), 1000), ''), now())
  on conflict (reporter, message_id) where status = 'open' do update set note = excluded.note
  returning id into v_id;
  return v_id;
end $function$;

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
       where x.reporter = v_me and x.created_at > now() - interval '1 day') >= horsegpt.setting_int('reports_per_day', 10) then
    raise exception 'HG_REPORT_LIMIT: % reports a day; try again tomorrow', horsegpt.setting_int('reports_per_day', 10) using errcode = '54000';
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
  if v_owner is null then raise exception 'HG_NOT_FOUND: nothing to report' using errcode = '22023'; end if;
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

CREATE OR REPLACE FUNCTION horsegpt.barn_announce(p_barn uuid, p_audience text, p_title text, p_body text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_me uuid := (select auth.uid()); v_id uuid; v_n int := 0; r record; v_slug text;
begin
  if not horsegpt.barn_can_announce(p_barn) then
    raise exception 'HG_NOT_ALLOWED: only the barn owner or a manager sends announcements' using errcode = '42501';
  end if;
  if p_audience is null or p_audience not in ('everyone', 'clients', 'staff') then
    raise exception 'HG_BAD_AUDIENCE: pick who it is for' using errcode = '22023';
  end if;
  if not horsegpt.is_admin() and (select count(*) from horsegpt.barn_announcements a
       where a.sender_id = v_me and a.created_at > now() - interval '1 day') >= horsegpt.setting_int('barn_announcements_per_day', 20) then
    raise exception 'HG_RATE_LIMIT: % announcements a day; try again tomorrow', horsegpt.setting_int('barn_announcements_per_day', 20) using errcode = '54000';
  end if;
  insert into horsegpt.barn_announcements (barn_id, sender_id, audience, title, body)
  values (p_barn, v_me, p_audience, btrim(p_title), btrim(p_body)) returning id into v_id;
  select p.slug into v_slug from horsegpt.profiles p where p.id = p_barn;
  for r in select bp.user_id from horsegpt._barn_people(p_barn, p_audience) bp where bp.user_id <> v_me loop
    perform horsegpt.notify(r.user_id, 'messages', 'barn_announcement', left(btrim(p_title), 200), left(btrim(p_body), 300),
      '/barn-announcements?barn=' || p_barn, v_me, 'barn_announcement', v_id);
    v_n := v_n + 1;
  end loop;
  update horsegpt.barn_announcements set sent_count = v_n where id = v_id;
  return v_id;
end $function$;

CREATE OR REPLACE FUNCTION horsegpt.booking_offer_save(p_id uuid, p_kind text, p_title text, p_place text, p_details text, p_minutes integer, p_capacity integer, p_price_cents integer, p_open_times jsonb, p_tz text, p_active boolean DEFAULT true, p_profile_id uuid DEFAULT NULL::uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_me uuid := (select auth.uid()); v_id uuid; w jsonb;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  if jsonb_typeof(p_open_times) <> 'array' then raise exception 'HG_BAD_TIMES: open times' using errcode = '22023'; end if;
  for w in select * from jsonb_array_elements(p_open_times) loop
    if (w->>'dow') !~ '^[0-6]$' or (w->>'start') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' or (w->>'end') !~ '^([01][0-9]|2[0-4]):[0-5][0-9]$'
       or (w->>'end') <= (w->>'start') then
      raise exception 'HG_BAD_TIMES: each open time needs a day, a start and a later end' using errcode = '22023';
    end if;
  end loop;
  if p_tz is null or not exists (select 1 from pg_catalog.pg_timezone_names where name = p_tz) then
    raise exception 'HG_BAD_TZ: unknown time zone' using errcode = '22023';
  end if;
  if p_profile_id is not null and not exists (select 1 from horsegpt.profiles pr where pr.id = p_profile_id and pr.owner_id = v_me) then
    p_profile_id := null;
  end if;
  if p_id is null then
    if (select count(*) from horsegpt.booking_offers where owner_id = v_me) >= horsegpt.setting_int('booking_offers_max', 50) then
      raise exception 'HG_LIMIT: % bookable things per member', horsegpt.setting_int('booking_offers_max', 50) using errcode = '54000';
    end if;
    insert into horsegpt.booking_offers (owner_id, profile_id, kind, title, place, details, minutes, capacity, price_cents, open_times, tz, active)
    values (v_me, p_profile_id, p_kind, btrim(p_title), nullif(btrim(p_place), ''), nullif(btrim(p_details), ''), p_minutes, p_capacity,
            p_price_cents, p_open_times, p_tz, coalesce(p_active, true))
    returning id into v_id;
  else
    update horsegpt.booking_offers set kind = p_kind, title = btrim(p_title), place = nullif(btrim(p_place), ''),
      details = nullif(btrim(p_details), ''), minutes = p_minutes, capacity = p_capacity, price_cents = p_price_cents,
      open_times = p_open_times, tz = p_tz, active = coalesce(p_active, true), profile_id = p_profile_id, updated_at = now()
    where id = p_id and owner_id = v_me returning id into v_id;
    if v_id is null then raise exception 'HG_NOT_YOURS' using errcode = '42501'; end if;
  end if;
  return v_id;
end $function$;

CREATE OR REPLACE FUNCTION horsegpt.booking_request(p_offer uuid, p_starts_at timestamp with time zone, p_horse text DEFAULT NULL::text, p_note text DEFAULT NULL::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_me uuid := (select auth.uid()); o record; v_id uuid; v_slot record;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  select * into o from horsegpt.booking_offers where id = p_offer and active;
  if o.id is null then raise exception 'HG_NOT_FOUND: this booking is not open' using errcode = 'P0002'; end if;
  if o.owner_id = v_me then raise exception 'HG_OWN: you can''t book your own slot' using errcode = '22023'; end if;
  if (select count(*) from horsegpt.offer_bookings where booker_id = v_me and created_at > now() - interval '1 day') >= horsegpt.setting_int('booking_requests_per_day', 20) then
    raise exception 'HG_LIMIT: % bookings a day', horsegpt.setting_int('booking_requests_per_day', 20) using errcode = '54000';
  end if;
  perform pg_advisory_xact_lock(hashtext(p_offer::text || p_starts_at::text));
  select * into v_slot from horsegpt.booking_open_slots(p_offer, (p_starts_at at time zone o.tz)::date, 1) s where s.starts_at = p_starts_at;
  if v_slot.starts_at is null then raise exception 'HG_TAKEN: that time is no longer open' using errcode = '23P01'; end if;
  if exists (select 1 from horsegpt.offer_bookings where offer_id = p_offer and booker_id = v_me and starts_at = p_starts_at and status in ('requested', 'confirmed')) then
    raise exception 'HG_DUP: you already asked for this time' using errcode = '23505';
  end if;
  insert into horsegpt.offer_bookings (offer_id, booker_id, starts_at, ends_at, horse_name, note)
  values (p_offer, v_me, p_starts_at, v_slot.ends_at, nullif(left(btrim(p_horse), 120), ''), nullif(left(btrim(p_note), 1000), ''))
  returning id into v_id;
  perform horsegpt.notify(o.owner_id, 'reminders', 'booking_request', 'New booking request: ' || o.title,
    to_char(p_starts_at at time zone o.tz, 'Dy Mon DD, HH12:MI AM') || coalesce(' · ' || nullif(btrim(p_horse), ''), ''),
    '/book/manage', v_me, 'booking', v_id);
  return v_id;
end $function$;

CREATE OR REPLACE FUNCTION horsegpt.business_enquiry_create(p_org text, p_type text, p_wants text[], p_size text, p_message text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_id uuid; v_ticket uuid;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  if (select count(*) from horsegpt.business_enquiries b where b.user_id = (select auth.uid()) and b.created_at > now() - interval '1 day') >= horsegpt.setting_int('business_enquiries_per_day', 5) then
    raise exception 'HG_LIMIT: % enquiries a day; email support@horsegpt.com', horsegpt.setting_int('business_enquiries_per_day', 5) using errcode = '54000';
  end if;
  insert into horsegpt.business_enquiries (user_id, org_name, org_type, wants, size, message)
  values ((select auth.uid()), btrim(p_org), p_type, coalesce(p_wants, '{}'), nullif(p_size, ''), btrim(p_message))
  returning id into v_id;
  begin
    select t.id into v_ticket from horsegpt.support_ticket_create('other', left('HorseGPT for your business: ' || btrim(p_org), 160),
      'Business enquiry (' || replace(p_type, '_', ' ') || ')' || chr(10) || 'Wants: ' || coalesce(array_to_string(p_wants, ', '), '') ||
      chr(10) || 'Size: ' || coalesce(p_size, 'not given') || chr(10) || chr(10) || btrim(p_message)) t;
    update horsegpt.business_enquiries set support_ticket_id = v_ticket where id = v_id;
  exception when others then
    null; -- ticket limit or support not switched on: the enquiry itself is saved
  end;
  return v_id;
end $function$;

CREATE OR REPLACE FUNCTION horsegpt.business_link_add(p_page uuid, p_role text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_id uuid;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  if p_role not in ('rides_for', 'trains_with', 'boards_at', 'works_for', 'customer', 'other') then
    raise exception 'HG_BAD_ROLE' using errcode = '22023';
  end if;
  if not horsegpt.can_view_profile(p_page) then raise exception 'HG_NOT_FOUND: page not found' using errcode = '22023'; end if;
  if (select count(*) from horsegpt.business_links l where l.user_id = (select auth.uid())
       and l.created_at > now() - interval '1 day') >= horsegpt.setting_int('business_links_per_day', 50) then
    raise exception 'HG_LIMIT: % links a day', horsegpt.setting_int('business_links_per_day', 50) using errcode = '54000';
  end if;
  insert into horsegpt.business_links (profile_id, user_id, role)
  values (p_page, (select auth.uid()), p_role)
  on conflict (profile_id, user_id, role) do nothing
  returning id into v_id;
  if v_id is null then
    select l.id into v_id from horsegpt.business_links l
    where l.profile_id = p_page and l.user_id = (select auth.uid()) and l.role = p_role;
  end if;
  return v_id;
end $function$;

CREATE OR REPLACE FUNCTION horsegpt.calendar_feed_create(p_label text DEFAULT NULL::text, p_barn uuid DEFAULT NULL::uuid, p_animals uuid[] DEFAULT NULL::uuid[], p_areas text[] DEFAULT NULL::text[])
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_token text := translate(encode(extensions.gen_random_bytes(24), 'base64'), '+/=', '-_');
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  if p_barn is not null and not horsegpt.barn_can(p_barn, 'any') then
    raise exception 'HG_NOT_ALLOWED: you are not on that barn' using errcode = '42501';
  end if;
  if (select count(*) from horsegpt.calendar_feeds f where f.user_id = (select auth.uid()) and f.revoked_at is null) >= horsegpt.setting_int('calendar_feeds_max', 10) then
    raise exception 'HG_FEED_LIMIT: % calendar links at most; turn one off first', horsegpt.setting_int('calendar_feeds_max', 10) using errcode = '54000';
  end if;
  insert into horsegpt.calendar_feeds (user_id, token_hash, label, barn_id, animal_ids, areas)
  values ((select auth.uid()), encode(extensions.digest(v_token, 'sha256'), 'hex'), nullif(left(btrim(coalesce(p_label, '')), 60), ''),
          p_barn, p_animals, p_areas);
  return v_token;
end $function$;

CREATE OR REPLACE FUNCTION horsegpt.care_invite_create(p_email text, p_role text, p_barn uuid DEFAULT NULL::uuid, p_animal uuid DEFAULT NULL::uuid, p_can_see_health boolean DEFAULT NULL::boolean, p_can_see_money boolean DEFAULT false, p_can_edit boolean DEFAULT false, p_all_horses boolean DEFAULT true, p_horse_ids uuid[] DEFAULT '{}'::uuid[], p_label text DEFAULT NULL::text, p_health_areas text[] DEFAULT NULL::text[])
 RETURNS TABLE(id uuid, code text, expires_at timestamp with time zone)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
#variable_conflict use_column
declare v_me uuid := (select auth.uid()); v_email text := nullif(lower(btrim(coalesce(p_email, ''))), ''); v_id uuid; v_h uuid;
  v_health boolean; v_areas text[];
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  if (p_barn is null) = (p_animal is null) then
    raise exception 'HG_TARGET: invite to a barn or to one horse' using errcode = '22023';
  end if;
  -- Barn invites still need the person's email; a one-horse share link may leave it out (one-time link).
  if (v_email is null and p_barn is not null) or (v_email is not null and v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$') then
    raise exception 'HG_BAD_EMAIL: type the email of the person you are inviting' using errcode = '22023';
  end if;
  if (select count(*) from horsegpt.care_invites i where i.created_by = v_me and i.created_at > now() - interval '1 day') >= horsegpt.setting_int('care_invites_per_day', 50) then
    raise exception 'HG_INVITE_LIMIT: % team invites a day; try again tomorrow', horsegpt.setting_int('care_invites_per_day', 50) using errcode = '54000';
  end if;
  if p_health_areas is not null and not (p_health_areas <@ array['health', 'vaccines', 'farrier', 'dental', 'breeding']::text[]) then
    raise exception 'HG_BAD_AREA: pick health, vaccines, farrier, dental or breeding' using errcode = '22023';
  end if;
  v_health := coalesce(p_can_see_health, horsegpt.role_default_health(p_role));
  v_areas := case when v_health then '{}'::text[] else coalesce(p_health_areas, horsegpt.role_default_health_areas(p_role)) end;
  if p_barn is not null then
    if p_role not in ('manager', 'staff', 'client', 'vet', 'farrier', 'trainer') then
      raise exception 'HG_BAD_ROLE: pick manager, staff, client, vet, farrier or trainer' using errcode = '22023';
    end if;
    if not horsegpt._barn_access(v_me, p_barn, 'manage') then
      raise exception 'HG_NOT_ALLOWED: only the barn owner or a manager can invite' using errcode = '42501';
    end if;
    if (coalesce(p_can_see_money, false) or p_role = 'manager') and not horsegpt._barn_access(v_me, p_barn, 'owner') then
      raise exception 'HG_OWNER_ONLY: only the barn owner can give money access or add a manager' using errcode = '42501';
    end if;
    foreach v_h in array coalesce(p_horse_ids, '{}') loop
      if not horsegpt.animal_in_barn(v_h, p_barn) then
        raise exception 'HG_NOT_AT_BARN: every horse must be at this barn' using errcode = '22023';
      end if;
    end loop;
  else
    if not exists (select 1 from horsegpt.animals a where a.id = p_animal and a.owner_id = v_me) then
      raise exception 'HG_NOT_ALLOWED: only the horse owner can share this horse' using errcode = '42501';
    end if;
    if p_role not in ('vet', 'farrier', 'trainer', 'family', 'staff', 'client', 'manager', 'other') then
      raise exception 'HG_BAD_ROLE: pick a role' using errcode = '22023';
    end if;
  end if;
  insert into horsegpt.care_invites (barn_id, animal_id, role, can_see_health, can_see_money, can_edit, all_horses,
                                     horse_ids, label, invitee_email_hash, created_by, health_areas)
  values (p_barn, p_animal, p_role, v_health, coalesce(p_can_see_money, false),
          coalesce(p_can_edit, false), case when p_role = 'client' then false else coalesce(p_all_horses, true) end,
          coalesce(p_horse_ids, '{}'), nullif(left(btrim(coalesce(p_label, '')), 80), ''),
          case when v_email is null then null else horsegpt.email_hash(v_email) end, v_me, v_areas)
  returning care_invites.id into v_id;
  return query select i.id, i.code, i.expires_at from horsegpt.care_invites i where i.id = v_id;
end $function$;

CREATE OR REPLACE FUNCTION horsegpt.dm_send(p_thread uuid, p_body text, p_attachments jsonb DEFAULT '[]'::jsonb, p_card jsonb DEFAULT NULL::jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_me uuid := horsegpt_lockbox.my_link(); v_uid uuid := (select auth.uid()); v_other uuid; v_id uuid; v_why text;
begin
  if v_me is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  if not exists (select 1 from horsegpt_lockbox.dm_members m where m.thread_id = p_thread and m.link_id = v_me) then
    raise exception 'Thread not found' using errcode = '42501';
  end if;
  v_other := horsegpt.dm_other(p_thread);
  v_why := horsegpt.dm_can_message(v_other);
  if v_why <> 'ok' then raise exception 'HG_DM_NOT_ALLOWED: %', v_why using errcode = '42501'; end if;
  if not horsegpt.is_admin() and (select count(*) from horsegpt_lockbox.dm_messages d
       where d.sender_link = v_me and d.created_at > now() - interval '1 day') >= horsegpt.setting_int('private_messages_per_day', 100) then
    raise exception 'HG_RATE_LIMIT: % messages a day; try again tomorrow', horsegpt.setting_int('private_messages_per_day', 100) using errcode = '54000';
  end if;
  if exists (select 1 from jsonb_array_elements(coalesce(p_attachments, '[]'::jsonb)) a
             where coalesce(a ->> 'path', '') not like p_thread::text || '/' || v_uid::text || '/%'
                or coalesce(a ->> 'kind', '') not in ('photo', 'video', 'file')) then
    raise exception 'HG_BAD_ATTACHMENT: upload the file to this conversation first' using errcode = '22023';
  end if;
  if p_card is not null and (p_card ->> 'kind' not in ('animal', 'profile') or (p_card ->> 'id') is null) then
    raise exception 'HG_BAD_CARD' using errcode = '22023';
  end if;
  insert into horsegpt_lockbox.dm_messages (thread_id, sender_link, body, attachments, card)
  values (p_thread, v_me, nullif(btrim(coalesce(p_body, '')), ''), coalesce(p_attachments, '[]'::jsonb), p_card)
  returning id into v_id;
  update horsegpt_lockbox.dm_threads set last_message_at = now() where id = p_thread;
  update horsegpt_lockbox.dm_members set last_read_at = now() where thread_id = p_thread and link_id = v_me;
  perform horsegpt.notify(v_other, 'messages', 'new_message', 'New message', null, '/messages/' || p_thread, v_uid, 'thread', p_thread);
  return v_id;
end $function$;

CREATE OR REPLACE FUNCTION horsegpt.doc_save(p_id uuid, p_title text, p_kind text DEFAULT 'other'::text, p_format text DEFAULT 'markdown'::text, p_body text DEFAULT ''::text, p_conversation uuid DEFAULT NULL::uuid, p_project uuid DEFAULT NULL::uuid, p_animal uuid DEFAULT NULL::uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_link uuid := horsegpt_lockbox.my_link(); v_id uuid; v_doc horsegpt_lockbox.chat_documents%rowtype;
begin
  if v_link is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  if p_conversation is not null and horsegpt_lockbox.conv_access(p_conversation) is null then
    raise exception 'Chat not found' using errcode = '42501';
  end if;
  if p_project is not null and coalesce(horsegpt_lockbox.project_role(p_project), 'viewer') = 'viewer' then
    raise exception 'Project not found' using errcode = '42501';
  end if;
  if p_animal is not null and not exists (select 1 from horsegpt.animals an where an.id = p_animal and an.owner_id = (select auth.uid())) then
    raise exception 'HG_NOT_FOUND: you can save documents only to your own horses' using errcode = '22023';
  end if;
  if p_id is null then
    if (select count(*) from horsegpt_lockbox.chat_documents d where d.link_id = v_link) >= horsegpt.setting_int('chat_documents_max', 1000) then
      raise exception 'HG_DOC_LIMIT: % documents at most', horsegpt.setting_int('chat_documents_max', 1000) using errcode = '54000';
    end if;
    insert into horsegpt_lockbox.chat_documents (link_id, conversation_id, project_id, animal_id, title, kind, format, body)
    values (v_link, p_conversation, p_project, p_animal, btrim(p_title), coalesce(p_kind, 'other'),
            coalesce(p_format, 'markdown'), coalesce(p_body, ''))
    returning id into v_id;
    return v_id;
  end if;
  select * into v_doc from horsegpt_lockbox.chat_documents d where d.id = p_id;
  if not found or not (v_doc.link_id = v_link
                       or (v_doc.project_id is not null and horsegpt_lockbox.project_role(v_doc.project_id) in ('owner', 'editor'))) then
    raise exception 'Document not found' using errcode = '42501';
  end if;
  update horsegpt_lockbox.chat_documents d set
    title = coalesce(nullif(btrim(p_title), ''), d.title), kind = coalesce(p_kind, d.kind), format = coalesce(p_format, d.format),
    body = coalesce(p_body, d.body), conversation_id = coalesce(p_conversation, d.conversation_id),
    project_id = coalesce(p_project, d.project_id), animal_id = coalesce(p_animal, d.animal_id)
  where d.id = p_id;
  return p_id;
end $function$;

CREATE OR REPLACE FUNCTION horsegpt.donation_start(p_fundraiser uuid, p_amount_cents integer, p_show_name boolean, p_message text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_id uuid; v_f horsegpt.fundraisers;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  select * into v_f from horsegpt.fundraisers f where f.id = p_fundraiser;
  if not found or horsegpt.blocked_either(v_f.created_by) then raise exception 'HG_NOT_FOUND: no such fundraiser' using errcode = '22023'; end if;
  if v_f.status <> 'open' or (v_f.ends_on is not null and v_f.ends_on < current_date) then
    raise exception 'HG_CLOSED: this fundraiser is closed' using errcode = '22023';
  end if;
  if p_amount_cents is null or p_amount_cents < 100 or p_amount_cents > 1000000 then
    raise exception 'HG_AMOUNT: give between $1 and $10,000' using errcode = '22023';
  end if;
  if (select count(*) from horsegpt.fundraiser_donations d
      where d.donor_id = (select auth.uid()) and d.created_at > now() - interval '1 hour') >= horsegpt.setting_int('gift_tries_per_hour', 20) then
    raise exception 'HG_LIMIT: too many tries; wait an hour' using errcode = '54000';
  end if;
  insert into horsegpt.fundraiser_donations (fundraiser_id, amount_cents, show_name, message)
  values (p_fundraiser, p_amount_cents, coalesce(p_show_name, true), nullif(left(btrim(coalesce(p_message, '')), 300), ''))
  returning id into v_id;
  return v_id;
end $function$;

CREATE OR REPLACE FUNCTION horsegpt.emergency_contact_save(p_name text, p_phone text, p_relation text DEFAULT NULL::text, p_id uuid DEFAULT NULL::uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_id uuid; v_uid uuid := (select auth.uid());
begin
  if v_uid is null or not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  if p_id is null then
    if (select count(*) from horsegpt_lockbox.emergency_contacts where user_id = v_uid) >= horsegpt.setting_int('emergency_contacts_max', 10) then
      raise exception 'HG_LIMIT: up to % emergency contacts', horsegpt.setting_int('emergency_contacts_max', 10) using errcode = '22023';
    end if;
    insert into horsegpt_lockbox.emergency_contacts (user_id, name, phone, relation, sort)
    values (v_uid, btrim(p_name), btrim(p_phone), nullif(btrim(coalesce(p_relation, '')), ''),
            (select coalesce(max(sort), -1) + 1 from horsegpt_lockbox.emergency_contacts where user_id = v_uid))
    returning id into v_id;
  else
    update horsegpt_lockbox.emergency_contacts set name = btrim(p_name), phone = btrim(p_phone),
           relation = nullif(btrim(coalesce(p_relation, '')), '')
     where id = p_id and user_id = v_uid returning id into v_id;
    if v_id is null then raise exception 'HG_NOT_FOUND' using errcode = '42501'; end if;
  end if;
  return v_id;
end $function$;

CREATE OR REPLACE FUNCTION horsegpt.event_claim_submit(p_event uuid, p_role text DEFAULT 'producer'::text, p_proof_link text DEFAULT NULL::text, p_note text DEFAULT NULL::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_id uuid;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  if not horsegpt.can_view_event(p_event) then raise exception 'HG_NOT_FOUND: event not found' using errcode = '22023'; end if;
  if horsegpt.can_run_event(p_event) and not horsegpt.is_admin() then
    raise exception 'HG_ALREADY_YOURS: you already run this event' using errcode = '22023';
  end if;
  if p_role not in ('producer', 'secretary') then raise exception 'HG_BAD_ROLE: producer or secretary' using errcode = '22023'; end if;
  if (select count(*) from horsegpt.event_claims c where c.claimer = (select auth.uid()) and c.created_at > now() - interval '1 day') >= horsegpt.setting_int('event_claims_per_day', 10) then
    raise exception 'HG_RATE_LIMIT: % a day', horsegpt.setting_int('event_claims_per_day', 10) using errcode = '54000';
  end if;
  insert into horsegpt.event_claims (event_id, claimer, role, proof_link, note)
  values (p_event, (select auth.uid()), p_role, p_proof_link, nullif(left(btrim(coalesce(p_note, '')), 1000), ''))
  returning id into v_id;
  return v_id;
end $function$;

CREATE OR REPLACE FUNCTION horsegpt.fan_score_set(p_result uuid, p_score numeric)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_me uuid := (select auth.uid()); r horsegpt.results%rowtype;
begin
  if not horsegpt.result_visible(p_result) then raise exception 'HG_NOT_FOUND: that run is not here' using errcode = '22023'; end if;
  select * into r from horsegpt.results where id = p_result;
  if r.status in ('official', 'corrected') and r.score is not null
     and exists (select 1 from horsegpt.fan_scores s where s.user_id = v_me and s.result_id = p_result) then
    raise exception 'HG_LOCKED: the official score is posted; your score is locked' using errcode = '22023';
  end if;
  if p_score is null or p_score < 0 or p_score > 1000 then raise exception 'HG_BAD_SCORE: enter a score from 0 to 1000' using errcode = '22023'; end if;
  if not horsegpt.is_admin() and (select count(*) from horsegpt.fan_scores s
       where s.user_id = v_me and s.updated_at > now() - interval '1 day') >= horsegpt.setting_int('fan_scores_per_day', 500) then
    raise exception 'HG_RATE_LIMIT: % a day; try again tomorrow', horsegpt.setting_int('fan_scores_per_day', 500) using errcode = '54000';
  end if;
  insert into horsegpt.fan_scores (user_id, result_id, class_id, score) values (v_me, p_result, r.class_id, round(p_score, 2))
  on conflict (user_id, result_id) do update set score = excluded.score;
end $function$;

CREATE OR REPLACE FUNCTION horsegpt.feature_listing_start(p_listing uuid, p_days integer)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_me uuid := (select auth.uid()); v_amount bigint; v_id uuid;
begin
  if v_me is null or not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  if p_days is null or p_days not in (7, 30) then
    raise exception 'HG_BAD_DAYS: pick 7 or 30 days' using errcode = '22023';
  end if;
  if not exists (select 1 from horsegpt.listings l where l.id = p_listing and l.seller_id = v_me
                 and l.status = 'active' and l.expires_at > now()) then
    raise exception 'HG_NOT_FOUND: only your own live ad can be featured' using errcode = '22023';
  end if;
  if (select count(*) from horsegpt.listing_feature_orders o where o.buyer_id = v_me
      and o.created_at > now() - interval '1 day') >= horsegpt.setting_int('featured_ad_orders_per_day', 10) then
    raise exception 'HG_RATE_LIMIT: % orders a day; try again tomorrow', horsegpt.setting_int('featured_ad_orders_per_day', 10) using errcode = '54000';
  end if;
  v_amount := coalesce((horsegpt.setting('featured_ad_prices') ->> p_days::text)::bigint,
                       0);  -- no setting = free (Kinnon 03:27Z)
  -- Free in the first month of a paid subscription: a trialing/active plan whose first start is under 30 days ago.
  if exists (select 1 from horsegpt.subscriptions s
             where (s.account_id = v_me or s.beneficiary_id = v_me) and s.status in ('trialing', 'active'))
     and (select min(s.created_at) from horsegpt.subscriptions s
          where (s.account_id = v_me or s.beneficiary_id = v_me) and s.status not in ('incomplete', 'incomplete_expired'))
         > now() - interval '30 days' then
    v_amount := 0;
  end if;
  insert into horsegpt.listing_feature_orders (listing_id, buyer_id, days, amount_cents)
  values (p_listing, v_me, p_days, v_amount) returning id into v_id;
  if v_amount = 0 then perform horsegpt.svc_feature_order_paid(v_id, null); end if; -- free: featured now
  return v_id;
end $function$;

CREATE OR REPLACE FUNCTION horsegpt.goal_copy(p_goal uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_me uuid := (select auth.uid()); g horsegpt.goals; v_new uuid;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  select * into g from horsegpt.goals where id = p_goal and is_public and archived_at is null;
  if not found or horsegpt.blocked_either(g.user_id) then raise exception 'HG_NOT_FOUND'; end if;
  select id into v_new from horsegpt.goals where user_id = v_me and copied_from = p_goal limit 1;
  if v_new is not null then return v_new; end if;
  if (select count(*) from horsegpt.goals where user_id = v_me and archived_at is null) >= horsegpt.setting_int('goals_max', 100) then raise exception 'HG_TOO_MANY'; end if;
  insert into horsegpt.goals (user_id, title, counts, target, period, source, starts_on, copied_from, copied_from_name)
  values (v_me, g.title, g.counts, g.target, g.period, g.source, current_date, g.id, horsegpt.display_name(g.user_id))
  returning id into v_new;
  return v_new;
end $function$;

CREATE OR REPLACE FUNCTION horsegpt.group_create(p_name text, p_kind text, p_about text DEFAULT NULL::text, p_join_rule text DEFAULT 'ask'::text, p_visibility text DEFAULT 'members'::text, p_city text DEFAULT NULL::text, p_state text DEFAULT NULL::text, p_donate_url text DEFAULT NULL::text, p_animal uuid DEFAULT NULL::uuid)
 RETURNS TABLE(id uuid, slug text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
#variable_conflict use_column
declare v_me uuid := (select auth.uid()); v_id uuid; v_slug text;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  if not horsegpt.is_adult_account(v_me) then
    raise exception 'HG_ADULTS_ONLY: an adult starts a group; ask a parent, coach or trainer to start it and add you' using errcode = '42501';
  end if;
  if not horsegpt.is_admin() and (select count(*) from horsegpt.groups g
       where g.owner_id = v_me and g.created_at > now() - interval '1 day') >= horsegpt.setting_int('new_groups_per_day', 5) then
    raise exception 'HG_RATE_LIMIT: % new groups a day; try again tomorrow', horsegpt.setting_int('new_groups_per_day', 5) using errcode = '54000';
  end if;
  if p_kind = 'ownership' then
    if p_animal is null then raise exception 'HG_PICK_HORSE: pick the horse this group is for' using errcode = '22023'; end if;
    if not (exists (select 1 from horsegpt.animals a where a.id = p_animal and a.owner_id = v_me)
            or exists (select 1 from horsegpt.animal_ties t where t.animal_id = p_animal and t.party_user_id = v_me
                       and t.role in ('owner', 'co_owner') and t.status = 'active')) then
      raise exception 'HG_NOT_OWNER: only an owner of this horse can start its ownership group' using errcode = '42501';
    end if;
  elsif p_animal is not null then
    raise exception 'HG_BAD_KIND: only ownership groups are tied to a horse' using errcode = '22023';
  end if;
  v_slug := horsegpt.group_slug_for(p_name);
  insert into horsegpt.groups (owner_id, slug, name, kind, about, city, state, join_rule, visibility, donate_url, animal_id)
  values (v_me, v_slug, btrim(p_name), coalesce(p_kind, 'club'), nullif(btrim(coalesce(p_about, '')), ''),
          nullif(btrim(coalesce(p_city, '')), ''), nullif(upper(btrim(coalesce(p_state, ''))), ''),
          coalesce(p_join_rule, 'ask'), coalesce(p_visibility, 'members'), nullif(btrim(coalesce(p_donate_url, '')), ''), p_animal)
  returning groups.id into v_id;
  insert into horsegpt.group_members (group_id, user_id, role, status, joined_at) values (v_id, v_me, 'owner', 'active', now());
  return query select v_id, v_slug;
end $function$;

CREATE OR REPLACE FUNCTION horsegpt.group_invite(p_group uuid, p_member_no bigint)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_me uuid := (select auth.uid()); v_user uuid; v_why text; v_slug text; v_name text;
begin
  if not horsegpt.group_admin(p_group) then raise exception 'HG_NOT_ALLOWED: group admins only' using errcode = '42501'; end if;
  select a.user_id into v_user from horsegpt.accounts a where a.member_no = p_member_no and a.status = 'active';
  if v_user is null then raise exception 'HG_NOT_FOUND: no member with that number' using errcode = '22023'; end if;
  v_why := horsegpt.contact_can_reach(v_user);
  if v_why = 'youth_rule' then
    raise exception 'HG_YOUTH_RULE: this member is under 18; they can join by asking, or be invited by someone they follow' using errcode = '42501';
  elsif v_why <> 'ok' then
    raise exception 'HG_NOT_FOUND: you can''t invite this member' using errcode = '22023';
  end if;
  if (select count(*) from horsegpt.group_members m where m.invited_by = v_me and m.created_at > now() - interval '1 day') >= horsegpt.setting_int('group_invites_per_day', 100) then
    raise exception 'HG_RATE_LIMIT: % invites a day; try again tomorrow', horsegpt.setting_int('group_invites_per_day', 100) using errcode = '54000';
  end if;
  insert into horsegpt.group_members (group_id, user_id, role, status, invited_by) values (p_group, v_user, 'member', 'invited', v_me)
  on conflict (group_id, user_id) do update set status = case when horsegpt.group_members.status = 'requested' then 'active'
                                                              else horsegpt.group_members.status end,
                                                joined_at = case when horsegpt.group_members.status = 'requested' then now()
                                                                 else horsegpt.group_members.joined_at end;
  select g.slug, g.name into v_slug, v_name from horsegpt.groups g where g.id = p_group;
  perform horsegpt.notify(v_user, 'invites', 'group_invite', 'You''re invited to ' || v_name, null, '/groups/' || v_slug, v_me, 'group', p_group);
  return 'invited';
end $function$;

CREATE OR REPLACE FUNCTION horsegpt.group_join(p_group uuid, p_note text DEFAULT NULL::text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_me uuid := (select auth.uid()); g horsegpt.groups%rowtype; v_status text; r record;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  if not horsegpt.group_visible(p_group) then raise exception 'HG_NOT_FOUND: that group is not here' using errcode = '22023'; end if;
  select * into g from horsegpt.groups where id = p_group;
  select m.status into v_status from horsegpt.group_members m where m.group_id = p_group and m.user_id = v_me;
  if v_status = 'active' then return 'active'; end if;
  if v_status = 'invited' or g.join_rule = 'open' then
    insert into horsegpt.group_members (group_id, user_id, role, status, joined_at) values (p_group, v_me, 'member', 'active', now())
    on conflict (group_id, user_id) do update set status = 'active', joined_at = now();
    return 'active';
  end if;
  if g.join_rule = 'invite' then
    raise exception 'HG_INVITE_ONLY: this group is invite only; ask someone in it to invite you' using errcode = '42501';
  end if;
  if v_status = 'requested' then return 'requested'; end if;
  if (select count(*) from horsegpt.group_members m where m.user_id = v_me and m.status = 'requested'
        and m.created_at > now() - interval '1 day') >= horsegpt.setting_int('group_join_requests_per_day', 20) then
    raise exception 'HG_RATE_LIMIT: % join requests a day; try again tomorrow', horsegpt.setting_int('group_join_requests_per_day', 20) using errcode = '54000';
  end if;
  insert into horsegpt.group_members (group_id, user_id, role, status, request_note)
  values (p_group, v_me, 'member', 'requested', nullif(left(btrim(coalesce(p_note, '')), 300), ''));
  for r in select m.user_id from horsegpt.group_members m where m.group_id = p_group and m.status = 'active' and m.role in ('owner', 'admin') loop
    perform horsegpt.notify(r.user_id, 'invites', 'group_request', 'Someone asked to join ' || g.name, null,
      '/groups/' || g.slug || '?show=members', v_me, 'group', p_group);
  end loop;
  return 'requested';
end $function$;

CREATE OR REPLACE FUNCTION horsegpt.guard_data_fixes()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if not horsegpt.is_admin() and (select count(*) from horsegpt.data_fixes f
      where f.reporter = new.reporter and f.created_at > now() - interval '1 day') >= horsegpt.setting_int('data_fixes_per_day', 20) then
    raise exception 'HG_RATE_LIMIT: % a day; try again tomorrow', horsegpt.setting_int('data_fixes_per_day', 20) using errcode = '54000';
  end if;
  return new;
end $function$;

CREATE OR REPLACE FUNCTION horsegpt.guard_events()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if tg_op = 'INSERT' then
    if new.status <> 'draft' and not horsegpt.is_producer() then
      raise exception 'HG_NOT_PRODUCER: apply to be a producer before publishing events' using errcode = '42501';
    end if;
    if new.hidden_at is not null or new.hidden_by is not null then
      raise exception 'That field cannot be set' using errcode = '42501';
    end if;
    if not horsegpt.is_admin() and (select count(*) from horsegpt.events e
        where e.owner_id = new.owner_id and e.created_at > now() - interval '1 day') >= horsegpt.setting_int('new_events_per_day', 20) then
      raise exception 'HG_RATE_LIMIT: % a day; try again tomorrow', horsegpt.setting_int('new_events_per_day', 20) using errcode = '54000';
    end if;
  else
    if new.owner_id is distinct from old.owner_id
       and not (new.owner_id is null and not exists (select 1 from auth.users u where u.id = old.owner_id)) then
      raise exception 'That field cannot be changed' using errcode = '42501';
    end if;
    if old.status = 'draft' and new.status <> 'draft' and not horsegpt.is_producer() then
      raise exception 'HG_NOT_PRODUCER: apply to be a producer before publishing events' using errcode = '42501';
    end if;
    if (new.hidden_at is distinct from old.hidden_at or new.hidden_by is distinct from old.hidden_by)
       and coalesce(current_setting('horsegpt.allow_hide', true), 'off') <> 'on' then
      raise exception 'Only an admin can hide or show this' using errcode = '42501';
    end if;
  end if;
  return new;
end $function$;

CREATE OR REPLACE FUNCTION horsegpt.guard_haul_limit()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if (select count(*) from horsegpt.haul_posts h
      where h.created_by = new.created_by and h.created_at > now() - interval '1 day') >= horsegpt.setting_int('hauling_posts_per_day', 20) then
    raise exception 'HG_RATE_LIMIT: % hauling posts a day; try again tomorrow', horsegpt.setting_int('hauling_posts_per_day', 20) using errcode = '54000';
  end if;
  return new;
end $function$;

CREATE OR REPLACE FUNCTION horsegpt.guard_listing()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare v_svc boolean := coalesce(current_setting('horsegpt.allow_listing_system', true), 'off') = 'on'
                         or (select auth.uid()) is null;
begin
  if tg_op = 'INSERT' then
    if not v_svc and (new.featured_until is not null or new.views <> 0) then
      raise exception 'HG_LISTING_LOCKED: featured date and views are set by HorseGPT only' using errcode = '42501';
    end if;
    if not v_svc and not horsegpt.is_admin() and (select count(*) from horsegpt.listings l
         where l.seller_id = new.seller_id and l.created_at > now() - interval '1 day') >= horsegpt.new_ads_per_day() then
      raise exception 'HG_RATE_LIMIT: % new ads a day; try again tomorrow', horsegpt.new_ads_per_day() using errcode = '54000';
    end if;
    new.expires_at := now() + interval '60 days';
  else
    if not v_svc and (new.featured_until is distinct from old.featured_until or new.views is distinct from old.views) then
      raise exception 'HG_LISTING_LOCKED: featured date and views are set by HorseGPT only' using errcode = '42501';
    end if;
    if new.seller_id is distinct from old.seller_id then
      raise exception 'HG_LISTING_LOCKED: an ad cannot move to another member' using errcode = '42501';
    end if;
    new.created_at := old.created_at;
    -- (re)activating starts a fresh 60 days
    if new.status = 'active' and old.status <> 'active' and not v_svc then
      new.expires_at := now() + interval '60 days';
    end if;
  end if;
  if exists (select 1 from jsonb_array_elements(new.photos) e
             where jsonb_typeof(e) <> 'object' or coalesce(e ->> 'path', '') not like new.seller_id::text || '/%'
                or char_length(e ->> 'path') > 300 or char_length(coalesce(e ->> 'alt', '')) > 200) then
    raise exception 'HG_LISTING_PHOTO: upload photos to your own folder first' using errcode = '22023';
  end if;
  if new.status = 'active' and (char_length(btrim(new.title)) < 3 or new.kind is null
       or (jsonb_array_length(new.photos) = 0 and new.kind not in ('tack', 'property'))) then
    raise exception 'HG_LISTING_INCOMPLETE: add a title and at least one photo before the ad goes live' using errcode = '22023';
  end if;
  if new.price_mode = 'free' then new.price_cents := null; end if;
  return new;
end $function$;

CREATE OR REPLACE FUNCTION horsegpt.guard_saved_alerts()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if (select count(*) from horsegpt.saved_alerts s where s.owner_id = new.owner_id) >= horsegpt.setting_int('saved_alerts_max', 50) then
    raise exception 'HG_ALERT_LIMIT: % alerts at most', horsegpt.setting_int('saved_alerts_max', 50) using errcode = '54000';
  end if;
  return new;
end $function$;

CREATE OR REPLACE FUNCTION horsegpt.guard_travel_stop_limit()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if (select count(*) from horsegpt.travel_stops s
       where s.created_by = new.created_by and s.created_at > now() - interval '1 day') >= horsegpt.setting_int('travel_stops_per_day', 20) then
    raise exception 'HG_LIMIT: up to % new stops a day', horsegpt.setting_int('travel_stops_per_day', 20) using errcode = '22023';
  end if;
  return new;
end $function$;

CREATE OR REPLACE FUNCTION horsegpt.guard_venue_pins()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if (select count(*) from horsegpt.venue_map_pins p where p.event_id = new.event_id) >= horsegpt.setting_int('map_pins_max', 80) then
    raise exception 'HG_TOO_MANY: % pins per map', horsegpt.setting_int('map_pins_max', 80) using errcode = '54000';
  end if;
  return new;
end $function$;

CREATE OR REPLACE FUNCTION horsegpt.guard_video_shares()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_why text;
begin
  if tg_op = 'INSERT' then
    if not exists (select 1 from horsegpt.training_logs l
                   where l.id = new.training_log_id and l.rider_id = new.owner_id and l.video_path is not null) then
      raise exception 'HG_NO_VIDEO: share one of your own rides that has a video' using errcode = '22023';
    end if;
    v_why := horsegpt.contact_can_reach(new.coach_id);
    if v_why <> 'ok' then
      raise exception 'HG_COACH_NOT_ALLOWED: %', v_why using errcode = '42501';
    end if;
    if (select count(*) from horsegpt.video_shares s where s.owner_id = new.owner_id and s.created_at > now() - interval '1 day') >= horsegpt.setting_int('video_shares_per_day', 30) then
      raise exception 'HG_SHARE_LIMIT: % shares a day', horsegpt.setting_int('video_shares_per_day', 30) using errcode = '54000';
    end if;
    perform horsegpt.notify(new.coach_id, 'messages', 'video_shared', horsegpt.display_name(new.owner_id) || ' shared a ride video with you',
      left(new.note, 300), '/coaching/' || new.training_log_id, new.owner_id, 'training_log', new.training_log_id);
  else
    if new.training_log_id is distinct from old.training_log_id or new.owner_id is distinct from old.owner_id
       or new.coach_id is distinct from old.coach_id or new.created_at is distinct from old.created_at then
      raise exception 'That field cannot be changed' using errcode = '42501';
    end if;
  end if;
  return new;
end $function$;

CREATE OR REPLACE FUNCTION horsegpt.guardian_add_child(p_first text, p_last text, p_birth_date date, p_consent_version text, p_ai_training boolean DEFAULT false)
 RETURNS TABLE(child_id uuid, profile_id uuid, slug text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_me uuid := (select auth.uid()); v_link uuid := horsegpt_lockbox.my_link(); v_child uuid; v_prof uuid; v_slug text;
begin
  if v_link is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  if horsegpt.is_minor_account(v_me) then
    raise exception 'HG_ADULT_ONLY: a parent or guardian 18 or older adds a child' using errcode = '42501';
  end if;
  if p_birth_date is null or p_birth_date > current_date or p_birth_date < current_date - interval '18 years' then
    raise exception 'HG_CHILD_AGE: child riders are under 18; 18 and older get their own account' using errcode = '22023';
  end if;
  if char_length(btrim(coalesce(p_consent_version, ''))) = 0 then
    raise exception 'HG_CONSENT: the parent must agree first' using errcode = '22023';
  end if;
  if (select count(*) from horsegpt_lockbox.child_riders c where c.guardian_link = v_link and c.moved_at is null) >= horsegpt.setting_int('children_per_parent_max', 10) then
    raise exception 'HG_CHILD_LIMIT: % child riders per parent', horsegpt.setting_int('children_per_parent_max', 10) using errcode = '54000';
  end if;
  v_slug := 'rider-' || encode(extensions.gen_random_bytes(6), 'hex');
  insert into horsegpt.profiles (kind, slug, name, is_minor, owner_id)
  values ('rider', v_slug, horsegpt.initials(p_first, p_last), true, v_me) returning id into v_prof;
  insert into horsegpt_lockbox.child_riders (guardian_link, first_name, last_name, thirteen_on, adult_on, profile_id)
  values (v_link, btrim(p_first), btrim(p_last), (p_birth_date + interval '13 years')::date,
          (p_birth_date + interval '18 years')::date, v_prof)
  returning id into v_child;
  insert into horsegpt_lockbox.guardian_links (guardian_link, child_id, approved_at) values (v_link, v_child, now());
  insert into horsegpt_lockbox.consent_records (link_id, child_id, purpose, version)
  values (v_link, v_child, 'child_account', left(btrim(p_consent_version), 40));
  if coalesce(p_ai_training, false) then
    insert into horsegpt_lockbox.consent_records (link_id, child_id, purpose, version)
    values (v_link, v_child, 'ai_training', left(btrim(p_consent_version), 40));
  end if;
  return query select v_child, v_prof, v_slug;
end $function$;

CREATE OR REPLACE FUNCTION horsegpt.learn_guard()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_uid uuid := (select auth.uid());
  v_admin boolean := horsegpt.is_admin();
  v_count int;
  v_base text;
  v_path text;
begin
  -- the database owner / server (seed content): no member rules
  if v_uid is null then
    if tg_op = 'UPDATE' then new.updated_at := now(); end if;
    if tg_table_name = 'learn_courses' then
      if new.slug is null then
        new.slug := trim(both '-' from regexp_replace(lower(new.title), '[^a-z0-9]+', '-', 'g'));
      end if;
    end if;
    return new;
  end if;
  if not horsegpt.is_member() then raise exception 'Sign in as a member first' using errcode = '42501'; end if;

  if tg_op = 'INSERT' then
    if not v_admin then
      if new.author_id is distinct from v_uid then raise exception 'HG_AUTHOR: you can only add items as yourself' using errcode = '42501'; end if;
      if new.status = 'published' or new.published_at is not null or new.published_by is not null then
        raise exception 'HG_PUBLISH: only a HorseGPT editor can publish' using errcode = '42501';
      end if;
      v_count := case tg_table_name
        when 'learn_courses' then (select count(*) from horsegpt.learn_courses t where t.author_id = v_uid and t.created_at > now() - interval '1 day')
        when 'learn_patterns' then (select count(*) from horsegpt.learn_patterns t where t.author_id = v_uid and t.created_at > now() - interval '1 day')
        when 'learn_videos' then (select count(*) from horsegpt.learn_videos t where t.author_id = v_uid and t.created_at > now() - interval '1 day') end;
      if v_count >= horsegpt.setting_int('learn_items_per_day', 20) then raise exception 'HG_RATE_LIMIT: % a day; try again tomorrow', horsegpt.setting_int('learn_items_per_day', 20) using errcode = '54000'; end if;
    else
      new.author_id := coalesce(new.author_id, v_uid);
      if new.status = 'published' then new.published_at := now(); new.published_by := v_uid; end if;
    end if;
    if new.hidden_at is not null or new.hidden_by is not null then
      raise exception 'That field cannot be set' using errcode = '42501';
    end if;
    if tg_table_name = 'learn_courses' then
      v_base := left(trim(both '-' from regexp_replace(lower(coalesce(nullif(new.slug, ''), new.title)), '[^a-z0-9]+', '-', 'g')), 60);
      v_base := trim(both '-' from v_base);
      if char_length(v_base) < 3 then v_base := v_base || case when v_base = '' then 'course' else '-course' end; end if;
      new.slug := v_base;
      if exists (select 1 from horsegpt.learn_courses c where c.slug = v_base) then
        new.slug := v_base || '-' || substr(md5(gen_random_uuid()::text), 1, 5);
      end if;
    end if;
  else
    if not v_admin then
      if new.author_id is distinct from old.author_id or new.published_at is distinct from old.published_at
         or new.published_by is distinct from old.published_by or new.hidden_at is distinct from old.hidden_at
         or new.hidden_by is distinct from old.hidden_by or new.created_at is distinct from old.created_at then
        raise exception 'That field cannot be changed' using errcode = '42501';
      end if;
      if new.status = 'published' and old.status <> 'published' then
        raise exception 'HG_PUBLISH: only a HorseGPT editor can publish' using errcode = '42501';
      end if;
      -- any change by the author to a published item sends it back for a check
      if old.status = 'published' and new.status = 'published' then new.status := 'submitted'; end if;
    else
      if new.status = 'published' and old.status <> 'published' then new.published_at := now(); new.published_by := v_uid; end if;
      if new.status <> 'published' and old.status = 'published' then new.published_at := null; new.published_by := null; end if;
    end if;
    new.updated_at := now();
  end if;

  if new.barn_id is not null and (tg_op = 'INSERT' or new.barn_id is distinct from old.barn_id)
     and not (horsegpt.barn_can(new.barn_id, 'any') or horsegpt.is_team_member(new.barn_id)) then
    raise exception 'HG_TEAM: you can only share with a farm or team you are on' using errcode = '42501';
  end if;
  -- files must be in the author's own folder (so nobody can point at someone else's private file)
  if tg_table_name in ('learn_patterns', 'learn_videos') then
    v_path := new.file_path;
    if v_path is not null and (tg_op = 'INSERT' or v_path is distinct from old.file_path)
       and split_part(v_path, '/', 1) <> coalesce(new.author_id, v_uid)::text then
      raise exception 'HG_FILE: that file is not in your folder' using errcode = '42501';
    end if;
  end if;
  return new;
end $function$;

CREATE OR REPLACE FUNCTION horsegpt.learn_lesson_guard()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_uid uuid := (select auth.uid()); v_author uuid; v_count int; v_base text;
begin
  if tg_op = 'UPDATE' then
    if new.course_id <> old.course_id then raise exception 'A lesson cannot move to another course' using errcode = '42501'; end if;
    new.updated_at := now();
  end if;
  if tg_op = 'INSERT' then
    if new.position is null then
      select coalesce(max(l.position), 0) + 1 into new.position from horsegpt.learn_lessons l where l.course_id = new.course_id;
    end if;
    if (select count(*) from horsegpt.learn_lessons l where l.course_id = new.course_id) >= horsegpt.setting_int('course_lessons_max', 60) then
      raise exception 'HG_LESSON_LIMIT: a course can have up to % lessons', horsegpt.setting_int('course_lessons_max', 60) using errcode = '54000';
    end if;
  end if;
  if new.slug is null or (tg_op = 'UPDATE' and new.title is distinct from old.title and new.slug = old.slug and v_uid is not null) then
    v_base := left(trim(both '-' from regexp_replace(lower(new.title), '[^a-z0-9]+', '-', 'g')), 60);
    v_base := trim(both '-' from v_base);
    if char_length(v_base) < 3 then v_base := v_base || case when v_base = '' then 'lesson' else '-lesson' end; end if;
    new.slug := v_base;
    if exists (select 1 from horsegpt.learn_lessons l where l.course_id = new.course_id and l.slug = v_base and l.id <> new.id) then
      new.slug := v_base || '-' || new.position;
    end if;
  end if;
  if v_uid is null then return new; end if;
  select c.author_id into v_author from horsegpt.learn_courses c where c.id = new.course_id;
  if tg_op = 'INSERT' and not horsegpt.is_admin() then
    select count(*) into v_count from horsegpt.learn_lessons l join horsegpt.learn_courses c on c.id = l.course_id
    where c.author_id = v_uid and l.created_at > now() - interval '1 day';
    if v_count >= horsegpt.setting_int('new_lessons_per_day', 60) then raise exception 'HG_RATE_LIMIT: % lessons a day; try again tomorrow', horsegpt.setting_int('new_lessons_per_day', 60) using errcode = '54000'; end if;
  end if;
  if new.audio_path is not null and (tg_op = 'INSERT' or new.audio_path is distinct from old.audio_path)
     and split_part(new.audio_path, '/', 1) not in (v_uid::text, coalesce(v_author::text, '')) then
    raise exception 'HG_FILE: that file is not in your folder' using errcode = '42501';
  end if;
  return new;
end $function$;

CREATE OR REPLACE FUNCTION horsegpt.learn_purchase_start(p_kind text, p_id uuid)
 RETURNS TABLE(purchase_id uuid, amount_cents integer, item_title text, creator_name text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_uid uuid := (select auth.uid()); v_price horsegpt.learn_prices%rowtype; v_title text; v_id uuid;
begin
  if not horsegpt.is_member() then raise exception 'Sign in as a member first' using errcode = '42501'; end if;
  select * into v_price from horsegpt.learn_prices p where p.item_kind = p_kind and p.item_id = p_id;
  if v_price.item_id is null or v_price.access <> 'paid' then raise exception 'HG_NOT_FOR_SALE: this is not for sale' using errcode = '22023'; end if;
  if not coalesce((select pw.unlocked is not null from horsegpt.learn_paywall(p_kind, p_id) pw), false) then
    raise exception 'HG_NOT_FOUND: that is not available' using errcode = '42501';
  end if;
  if v_price.creator_id = v_uid then raise exception 'HG_OWN: this is yours already' using errcode = '22023'; end if;
  if horsegpt.blocked_either(v_price.creator_id) or not horsegpt.account_active(v_price.creator_id) then
    raise exception 'HG_NOT_FOUND: that is not available' using errcode = '42501';
  end if;
  if horsegpt.learn_unlocked(p_kind, p_id) then raise exception 'HG_HAVE_IT: you already have this' using errcode = '22023'; end if;
  if (select count(*) from horsegpt.learn_purchases b where b.buyer_id = v_uid and b.created_at > now() - interval '1 hour') >= horsegpt.setting_int('learn_purchase_tries_per_hour', 20) then
    raise exception 'HG_RATE_LIMIT: too many tries; wait an hour' using errcode = '54000';
  end if;
  v_title := case p_kind when 'course' then (select c.title from horsegpt.learn_courses c where c.id = p_id)
                         else (select v.title from horsegpt.learn_videos v where v.id = p_id) end;
  update horsegpt.learn_purchases set status = 'canceled'
  where buyer_id = v_uid and item_kind = p_kind and item_id = p_id and status = 'pending';
  insert into horsegpt.learn_purchases (buyer_id, creator_id, item_kind, item_id, item_title, amount_cents)
  values (v_uid, v_price.creator_id, p_kind, p_id, v_title, v_price.price_cents) returning id into v_id;
  return query select v_id, v_price.price_cents, v_title, horsegpt.learn_author_name(v_price.creator_id);
end $function$;
