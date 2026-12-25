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
  ('learn_items_per_day', '20'::jsonb, false, true, 'How many courses, videos or articles, counted for each kind, one member can add in 24 hours.', 'integer', 1, 1000, null, false, 'New Learn items a day', 'Learn', 'items'),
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
  ('chat_project_people_max', '25'::jsonb, false, true, 'How many people one chat project can be shared with.', 'integer', 1, 1000, null, false, 'People on a chat project', 'Limits', 'people'),
  ('record_votes_per_day', '30'::jsonb, false, true, 'How many votes on records one member can cast in 24 hours.', 'integer', 1, 1000, null, false, 'Record votes a day', 'Daily limits', 'votes'),
  ('rehoming_messages_per_day', '30'::jsonb, false, true, 'How many messages about horses that need a home one member can send in 24 hours.', 'integer', 1, 1000, null, false, 'Rehoming messages a day', 'Daily limits', 'messages'),
  ('service_share_invites_per_day', '25'::jsonb, false, true, 'How many people one member can invite to a shared service in 24 hours.', 'integer', 1, 1000, null, false, 'Shared service invites a day', 'Invites', 'invites'),
  ('chat_links_per_day', '50'::jsonb, false, true, 'How many chat links one member can make in 24 hours.', 'integer', 1, 1000, null, false, 'Shared chat links a day', 'Daily limits', 'links'),
  ('typed_results_per_day', '50'::jsonb, false, true, 'How many results one member can type in in 24 hours.', 'integer', 1, 5000, null, false, 'Typed results a day', 'Daily limits', 'results'),
  ('stallion_bookings_per_day', '20'::jsonb, false, true, 'How many stallion bookings one member can ask for in 24 hours.', 'integer', 1, 1000, null, false, 'Stallion booking requests a day', 'Breeding', 'requests'),
  ('support_questions_per_day', '10'::jsonb, false, true, 'How many support questions one member can send in 24 hours.', 'integer', 1, 1000, null, false, 'Support questions a day', 'Support', 'questions'),
  ('team_join_requests_per_day', '20'::jsonb, false, true, 'How many teams one member can ask to join in 24 hours.', 'integer', 1, 1000, null, false, 'Requests to join teams a day', 'Daily limits', 'requests'),
  ('uploads_per_day', '200'::jsonb, false, true, 'How many files one member can upload in 24 hours.', 'integer', 1, 10000, null, false, 'Uploads a day', 'Uploads', 'files'),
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
    ('chat_project_people_max', 'chat-ai'),
    ('record_votes_per_day', 'results-standings'),
    ('rehoming_messages_per_day', 'clubs'),
    ('service_share_invites_per_day', 'invites-affiliates'),
    ('chat_links_per_day', 'chat-ai'),
    ('typed_results_per_day', 'results-standings'),
    ('stallion_bookings_per_day', 'breeding-stallions'),
    ('support_questions_per_day', 'admin-support'),
    ('team_join_requests_per_day', 'clubs'),
    ('uploads_per_day', 'uploads-documents'),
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
      execute format('select count(*) from horsegpt.%I t where t.author_id = $1 and t.created_at > now() - interval ''1 day''',
                     tg_table_name) into v_count using v_uid;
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

CREATE OR REPLACE FUNCTION horsegpt.learn_question_add(p_course uuid, p_prompt text, p_choices text[], p_answer integer, p_explanation text DEFAULT ''::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_quiz uuid; v_id uuid; v_pos int; v_title text;
begin
  if not horsegpt.learn_course_editable(p_course) then raise exception 'HG_NOT_YOURS: only the course author can add questions' using errcode = '42501'; end if;
  if not horsegpt.is_admin() and (select count(*) from horsegpt.learn_quiz_questions qq join horsegpt.learn_quizzes q on q.id = qq.quiz_id
       join horsegpt.learn_courses c on c.id = q.course_id
       where c.author_id = (select auth.uid()) and qq.created_at > now() - interval '1 day') >= horsegpt.setting_int('quiz_questions_per_day', 100) then
    raise exception 'HG_RATE_LIMIT: % questions a day; try again tomorrow', horsegpt.setting_int('quiz_questions_per_day', 100) using errcode = '54000';
  end if;
  select q.id into v_quiz from horsegpt.learn_quizzes q where q.course_id = p_course;
  if v_quiz is null then
    select c.title into v_title from horsegpt.learn_courses c where c.id = p_course;
    insert into horsegpt.learn_quizzes (course_id, kind, title) values (p_course, 'course', left('Quiz: ' || v_title, 120))
    returning id into v_quiz;
  end if;
  select coalesce(max(qq.position), 0) + 1 into v_pos from horsegpt.learn_quiz_questions qq where qq.quiz_id = v_quiz;
  if v_pos > horsegpt.setting_int('questions_per_quiz_max', 20) then raise exception 'HG_QUESTION_LIMIT: a quiz can have up to % questions', horsegpt.setting_int('questions_per_quiz_max', 20) using errcode = '54000'; end if;
  insert into horsegpt.learn_quiz_questions (quiz_id, position, prompt, choices, answer, explanation)
  values (v_quiz, v_pos, btrim(p_prompt), (select array_agg(btrim(c) order by o) from unnest(p_choices) with ordinality u(c, o)),
          p_answer, coalesce(btrim(p_explanation), ''))
  returning id into v_id;
  if not horsegpt.is_admin() then
    update horsegpt.learn_courses set status = 'submitted' where id = p_course and status = 'published';
  end if;
  return v_id;
end $function$;

CREATE OR REPLACE FUNCTION horsegpt.learn_quiz_submit(p_quiz uuid, p_answers integer[])
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_uid uuid := (select auth.uid()); v_total int; v_score int; v_id uuid;
begin
  if not horsegpt.is_member() then raise exception 'Sign in as a member first' using errcode = '42501'; end if;
  if not horsegpt.learn_quiz_visible(p_quiz) then raise exception 'HG_NOT_FOUND: that quiz is not available' using errcode = '42501'; end if;
  if coalesce(cardinality(p_answers), 0) > 30 then raise exception 'Too many answers' using errcode = '22023'; end if;
  if (select count(*) from horsegpt.learn_quiz_attempts a where a.user_id = v_uid and a.created_at > now() - interval '1 day') >= horsegpt.setting_int('quiz_tries_per_day', 300) then
    raise exception 'HG_RATE_LIMIT: % quiz tries a day; try again tomorrow', horsegpt.setting_int('quiz_tries_per_day', 300) using errcode = '54000';
  end if;
  select count(*)::int, count(*) filter (where p_answers[q.n] = q.answer)::int into v_total, v_score
  from (select qq.answer, row_number() over (order by qq.position) as n
        from horsegpt.learn_quiz_questions qq where qq.quiz_id = p_quiz) q;
  if v_total = 0 then raise exception 'HG_EMPTY_QUIZ: this quiz has no questions yet' using errcode = '22023'; end if;
  insert into horsegpt.learn_quiz_attempts (user_id, quiz_id, score, total, answers)
  values (v_uid, p_quiz, v_score, v_total,
          (select coalesce(array_agg(coalesce(p_answers[i], -1)::smallint order by i), '{}')
           from generate_series(1, v_total) i))
  returning id into v_id;
  return v_id;
end $function$;

CREATE OR REPLACE FUNCTION horsegpt.learn_voice_send(p_rider_no bigint, p_title text, p_path text, p_seconds integer)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_uid uuid := (select auth.uid()); v_rider uuid; v_rule text; v_id uuid;
begin
  if not horsegpt.is_member() then raise exception 'Sign in as a member first' using errcode = '42501'; end if;
  select a.user_id into v_rider from horsegpt.accounts a where a.member_no = p_rider_no;
  if v_rider is null then raise exception 'HG_NO_MEMBER: no member has that number' using errcode = '22023'; end if;
  v_rule := horsegpt.dm_can_message(v_rider);
  if v_rule = 'self' then raise exception 'HG_SELF: you cannot send a note to yourself' using errcode = '22023'; end if;
  -- a linked parent can't play voice notes yet, so an adult who isn't the parent can't send one to a minor
  if v_rule = 'youth_rule' or (horsegpt.is_minor_account(v_rider) <> horsegpt.is_minor_account(v_uid)
                               and not horsegpt.is_linked_parent(v_uid, v_rider)
                               and not horsegpt.is_linked_parent(v_rider, v_uid)) then
    raise exception 'HG_YOUTH_RULE: riders under 18 get voice notes only from their own parent or friends under 18' using errcode = '42501';
  end if;
  if v_rule <> 'ok' then raise exception 'HG_UNAVAILABLE: that member cannot get notes right now' using errcode = '42501'; end if;
  if p_path is null or split_part(p_path, '/', 1) <> v_uid::text or p_path ~ '\.\.'
     or not exists (select 1 from storage.objects o where o.bucket_id = 'learn-media' and o.name = p_path) then
    raise exception 'HG_FILE: record the note again' using errcode = '22023';
  end if;
  if (select count(*) from horsegpt.learn_voice_notes n where n.coach_id = v_uid and n.created_at > now() - interval '1 day') >= horsegpt.setting_int('voice_notes_per_day', 50) then
    raise exception 'HG_RATE_LIMIT: % voice notes a day; try again tomorrow', horsegpt.setting_int('voice_notes_per_day', 50) using errcode = '54000';
  end if;
  insert into horsegpt.learn_voice_notes (coach_id, rider_id, title, file_path, seconds)
  values (v_uid, v_rider, coalesce(nullif(btrim(p_title), ''), 'Voice note'), p_path, p_seconds)
  returning id into v_id;
  return v_id;
end $function$;

CREATE OR REPLACE FUNCTION horsegpt.listing_contact(p_listing uuid, p_kind text, p_body text, p_offer_cents bigint DEFAULT NULL::bigint)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_me uuid := (select auth.uid()); v_l horsegpt.listings%rowtype; v_thread uuid; v_id uuid; v_text text;
  v_body text := btrim(coalesce(p_body, ''));
begin
  if v_me is null or not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  select * into v_l from horsegpt.listings l where l.id = p_listing;
  if not found or not horsegpt.can_view_listing(p_listing) or v_l.status <> 'active' or v_l.expires_at <= now() then
    raise exception 'HG_NOT_FOUND: this ad is not open' using errcode = '22023';
  end if;
  if v_l.seller_id = v_me or horsegpt.listing_is_mine(p_listing) then
    raise exception 'HG_OWN_LISTING: this is your own ad' using errcode = '22023';
  end if;
  if horsegpt.blocked_either(v_l.seller_id) then
    raise exception 'HG_DM_NOT_ALLOWED: unavailable' using errcode = '42501';
  end if;
  if p_kind is null or p_kind not in ('question', 'trial', 'offer', 'visit') then
    raise exception 'HG_BAD_KIND: pick question, trial, offer or visit' using errcode = '22023';
  end if;
  if char_length(v_body) not between 1 and 2000 then
    raise exception 'HG_BAD_BODY: write a message (up to 2000 characters)' using errcode = '22023';
  end if;
  if p_kind = 'offer' and (p_offer_cents is null or p_offer_cents < 1 or p_offer_cents > 10000000000) then
    raise exception 'HG_BAD_OFFER: enter your offer' using errcode = '22023';
  end if;
  if (select count(*) from horsegpt.listing_inquiries i where i.buyer_id = v_me and i.created_at > now() - interval '1 day') >= horsegpt.setting_int('seller_messages_per_day', 20) then
    raise exception 'HG_RATE_LIMIT: % messages to sellers a day; try again tomorrow', horsegpt.setting_int('seller_messages_per_day', 20) using errcode = '54000';
  end if;
  v_thread := horsegpt.dm_open(v_l.seller_id);   -- raises HG_DM_NOT_ALLOWED (blocked, youth rule, unavailable)
  v_text := case p_kind when 'question' then 'Question' when 'trial' then 'Trial request' when 'offer' then 'Offer'
                        else 'Visit request' end
            || ' about your ad "' || v_l.title || '"'
            || case when p_kind = 'offer' then ': $' || to_char(p_offer_cents / 100.0, 'FM999,999,999,990.00') else '' end
            || chr(10) || chr(10) || v_body;
  perform horsegpt.dm_send(v_thread, left(v_text, 4000), '[]'::jsonb,
    case when v_l.animal_id is not null then jsonb_build_object('kind', 'animal', 'id', v_l.animal_id) end);
  insert into horsegpt.listing_inquiries (listing_id, buyer_id, kind, body, offer_cents, dm_thread_id)
  values (p_listing, v_me, p_kind, v_body, case when p_kind = 'offer' then p_offer_cents end, v_thread)
  returning id into v_id;
  insert into horsegpt.sales_leads (created_by, barn_id, animal_id, buyer_name, buyer_user_id, source, status, listing_ref, notes)
  values (v_l.seller_id, null, v_l.animal_id, left(horsegpt.member_label(v_me, null), 120), v_me, 'HorseGPT market',
          case p_kind when 'offer' then 'offer' when 'visit' then 'visit' when 'trial' then 'visit' else 'new' end,
          p_listing, left(v_body, 2000));
  return v_id;
end $function$;

CREATE OR REPLACE FUNCTION horsegpt.meet_choose(p_user uuid, p_choice text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_me uuid := (select auth.uid());
begin
  if p_choice not in ('interested', 'pass') then raise exception 'Unknown choice' using errcode = '22023'; end if;
  if not horsegpt.meet_visible(p_user) or p_user = v_me then
    raise exception 'HG_NOT_FOUND: that card is not here' using errcode = '22023';
  end if;
  if not horsegpt.is_admin() and (select count(*) from horsegpt.meet_choices c
       where c.chooser = v_me and c.created_at > now() - interval '1 day') >= horsegpt.setting_int('meet_choices_per_day', 200) then
    raise exception 'HG_RATE_LIMIT: % a day; try again tomorrow', horsegpt.setting_int('meet_choices_per_day', 200) using errcode = '54000';
  end if;
  insert into horsegpt.meet_choices (chooser, target, choice) values (v_me, p_user, p_choice)
  on conflict (chooser, target) do update set choice = excluded.choice, created_at = now();
  if p_choice = 'interested' and exists (select 1 from horsegpt.meet_choices c
       where c.chooser = p_user and c.target = v_me and c.choice = 'interested') then
    perform horsegpt.notify(p_user, 'messages', 'meet_match', 'You have a new match in Meet', null, '/meet?show=matches', v_me, 'member', v_me);
    perform horsegpt.notify(v_me, 'messages', 'meet_match', 'You have a new match in Meet', null, '/meet?show=matches', p_user, 'member', p_user);
    return 'match';
  end if;
  return 'saved';
end $function$;

CREATE OR REPLACE FUNCTION horsegpt.memory_add(p_body text, p_source_conversation uuid DEFAULT NULL::uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_link uuid := horsegpt_lockbox.my_link(); v_id uuid;
begin
  if v_link is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  if not coalesce((select s.memory_on from horsegpt_lockbox.user_settings s where s.link_id = v_link), true) then
    raise exception 'HG_MEMORY_OFF: memory is switched off' using errcode = '22023';
  end if;
  if p_source_conversation is not null and not exists (
      select 1 from horsegpt_lockbox.conversations c
      where c.id = p_source_conversation and c.link_id = v_link and not c.is_temporary) then
    raise exception 'HG_NOT_SAVED: temporary or unknown chats are not remembered' using errcode = '22023';
  end if;
  if (select count(*) from horsegpt_lockbox.memory_items m where m.link_id = v_link) >= horsegpt.setting_int('ai_memories_max', 200) then
    raise exception 'HG_MEMORY_FULL: % notes at most; delete some first', horsegpt.setting_int('ai_memories_max', 200) using errcode = '54000';
  end if;
  insert into horsegpt_lockbox.memory_items (link_id, body, source_conversation)
  values (v_link, btrim(p_body), p_source_conversation) returning id into v_id;
  return v_id;
end $function$;

CREATE OR REPLACE FUNCTION horsegpt.on_follow()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_limit int := horsegpt.setting_int('follow_daily_limit', 200);
begin
  if new.source = 'manual' and not horsegpt.is_admin() and (
       select count(*) from horsegpt.follows f where f.follower = new.follower and f.source = 'manual'
         and f.created_at > now() - interval '1 day') >= v_limit then
    raise exception 'HG_RATE_LIMIT: % follows a day; try again tomorrow', v_limit using errcode = '54000';
  end if;
  if new.target_kind = 'member' and not new.is_private and new.source = 'manual' then
    perform horsegpt.notify(new.target_id, 'follows', 'new_follower', 'You have a new follower', null,
                            '/members/' || horsegpt.member_no_of(new.follower), new.follower, 'member', new.follower);
  end if;
  return new;
end $function$;

CREATE OR REPLACE FUNCTION horsegpt.guard_hidden_and_limits()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_limit int; v_count int;
begin
  if tg_op = 'INSERT' then
    if new.hidden_at is not null or new.hidden_by is not null then
      raise exception 'That field cannot be set' using errcode = '42501';
    end if;
    if not horsegpt.is_admin() then
      v_limit := case when tg_table_name = 'profiles' then horsegpt.setting_int('new_pages_per_day', 20) else horsegpt.setting_int('new_horses_per_day', 50) end;
      if tg_table_name = 'profiles' then
        select count(*) into v_count from horsegpt.profiles p
        where p.owner_id = new.owner_id and p.created_at > now() - interval '1 day';
      else
        select count(*) into v_count from horsegpt.animals a
        where a.owner_id = new.owner_id and a.created_at > now() - interval '1 day';
      end if;
      if v_count >= v_limit then
        raise exception 'HG_RATE_LIMIT: % a day; try again tomorrow', v_limit using errcode = '54000';
      end if;
    end if;
  elsif (new.hidden_at is distinct from old.hidden_at or new.hidden_by is distinct from old.hidden_by)
        and coalesce(current_setting('horsegpt.allow_hide', true), 'off') <> 'on' then
    raise exception 'Only an admin can hide or show this' using errcode = '42501';
  end if;
  return new;
end $function$;

CREATE OR REPLACE FUNCTION horsegpt.guard_social_rows()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_limit int; v_count int;
begin
  if tg_op = 'INSERT' then
    if new.hidden_at is not null or new.hidden_by is not null then
      raise exception 'That field cannot be set' using errcode = '42501';
    end if;
    if not horsegpt.is_admin() then
      if tg_table_name = 'posts' then
        v_limit := horsegpt.setting_int('posts_per_day', 30);
        select count(*) into v_count from horsegpt.posts p where p.author = new.author and p.created_at > now() - interval '1 day';
      else
        v_limit := horsegpt.setting_int('comments_per_day', 100);
        select count(*) into v_count from horsegpt.post_comments c where c.author = new.author and c.created_at > now() - interval '1 day';
      end if;
      if v_count >= v_limit then
        raise exception 'HG_RATE_LIMIT: % a day; try again tomorrow', v_limit using errcode = '54000';
      end if;
    end if;
  elsif (new.hidden_at is distinct from old.hidden_at or new.hidden_by is distinct from old.hidden_by)
        and coalesce(current_setting('horsegpt.allow_hide', true), 'off') <> 'on' then
    raise exception 'Only an admin can hide or show this' using errcode = '42501';
  end if;
  return new;
end $function$;

CREATE OR REPLACE FUNCTION horsegpt.place_bid(p_lot uuid, p_amount_cents bigint, p_max_cents bigint DEFAULT NULL::bigint)
 RETURNS TABLE(current_cents bigint, you_lead boolean, ends_at timestamp with time zone, reserve_met boolean, bid_count integer)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_me uuid := (select auth.uid());
  v_lot horsegpt.auction_lots%rowtype; v_a horsegpt.auctions%rowtype; v_seller uuid;
  v_lead horsegpt_lockbox.auction_leaders%rowtype; v_max bigint; v_min bigint; v_new bigint; v_no int; v_lead_no int;
  v_added int := 0; v_reserve bigint; v_outbid uuid;
begin
  if v_me is null or not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  select * into v_lot from horsegpt.auction_lots l where l.id = p_lot for update;
  if not found then raise exception 'HG_NOT_FOUND: no such lot' using errcode = '22023'; end if;
  select * into v_a from horsegpt.auctions a where a.id = v_lot.auction_id;
  if not horsegpt.can_view_auction(v_a.id) then raise exception 'HG_NOT_FOUND: no such lot' using errcode = '22023'; end if;
  select l.seller_id into v_seller from horsegpt.listings l where l.id = v_lot.listing_id;
  if v_a.host_id = v_me or v_seller = v_me or horsegpt.is_auction_host(v_a.id) then
    raise exception 'HG_OWN_LOT: you cannot bid on your own lot' using errcode = '22023';
  end if;
  if horsegpt.blocked_either(v_a.host_id) or horsegpt.blocked_either(v_seller) then
    raise exception 'HG_NOT_FOUND: no such lot' using errcode = '22023';
  end if;
  if v_a.status <> 'live' or now() < v_a.starts_at then
    raise exception 'HG_AUCTION_NOT_OPEN: bidding has not started' using errcode = '22023';
  end if;
  if v_lot.status <> 'open' or now() >= v_lot.ends_at then
    raise exception 'HG_LOT_CLOSED: bidding on this lot has ended' using errcode = '22023';
  end if;
  if (select count(*) from horsegpt.auction_bids b where b.bidder_id = v_me and not b.is_proxy
      and b.created_at > now() - interval '1 hour') >= horsegpt.setting_int('bids_per_hour', 60) then
    raise exception 'HG_RATE_LIMIT: % bids an hour; try again soon', horsegpt.setting_int('bids_per_hour', 60) using errcode = '54000';
  end if;
  v_min := case when v_lot.bid_count = 0 then v_lot.opening_cents else v_lot.current_cents + v_lot.increment_cents end;
  if p_amount_cents is null or p_amount_cents > 10000000000 then
    raise exception 'HG_BAD_AMOUNT: enter a bid' using errcode = '22023';
  end if;
  v_max := greatest(coalesce(p_max_cents, p_amount_cents), p_amount_cents);
  if v_max > 10000000000 then raise exception 'HG_BAD_AMOUNT: that maximum is too high' using errcode = '22023'; end if;

  -- bidder numbers per sale ("Bidder 3"); one lock per sale so numbers never repeat
  perform pg_advisory_xact_lock(hashtextextended('horsegpt.auction.' || v_a.id::text, 0));
  select b.bidder_no into v_no from horsegpt_lockbox.auction_bidders b where b.auction_id = v_a.id and b.bidder_id = v_me;
  if v_no is null then
    select coalesce(max(b.bidder_no), 0) + 1 into v_no from horsegpt_lockbox.auction_bidders b where b.auction_id = v_a.id;
    insert into horsegpt_lockbox.auction_bidders (auction_id, bidder_id, bidder_no) values (v_a.id, v_me, v_no);
  end if;

  select * into v_lead from horsegpt_lockbox.auction_leaders ld where ld.lot_id = p_lot;
  if found and v_lead.bidder_id = v_me then
    -- already winning: only the maximum can go up (the price does not rise against yourself)
    if v_max <= v_lead.max_cents then
      raise exception 'HG_BID_TOO_LOW: you already lead with a higher maximum' using errcode = '22023';
    end if;
    update horsegpt_lockbox.auction_leaders set max_cents = v_max where lot_id = p_lot;
    insert into horsegpt.auction_bids (lot_id, bidder_id, bidder_no, amount_cents, max_cents, is_proxy)
    values (p_lot, v_me, v_no, v_lot.current_cents, v_max, true);
    v_new := v_lot.current_cents;
  else
    if p_amount_cents < v_min then
      raise exception 'HG_BID_TOO_LOW: the lowest bid now is %', v_min using errcode = '22023';
    end if;
    if not found then
      v_new := p_amount_cents;
      insert into horsegpt.auction_bids (lot_id, bidder_id, bidder_no, amount_cents, max_cents)
      values (p_lot, v_me, v_no, v_new, v_max);
      v_added := 1;
      insert into horsegpt_lockbox.auction_leaders (lot_id, bidder_id, max_cents) values (p_lot, v_me, v_max);
    else
      select b.bidder_no into v_lead_no from horsegpt_lockbox.auction_bidders b
       where b.auction_id = v_a.id and b.bidder_id = v_lead.bidder_id;
      if v_max > v_lead.max_cents then
        -- the old leader's proxy bids up to their maximum, then this bid takes the lead one step above it
        if v_lead.max_cents > v_lot.current_cents then
          insert into horsegpt.auction_bids (lot_id, bidder_id, bidder_no, amount_cents, is_proxy)
          values (p_lot, v_lead.bidder_id, v_lead_no, v_lead.max_cents, true);
          v_added := v_added + 1;
        end if;
        v_new := greatest(p_amount_cents, least(v_max, v_lead.max_cents + v_lot.increment_cents));
        insert into horsegpt.auction_bids (lot_id, bidder_id, bidder_no, amount_cents, max_cents)
        values (p_lot, v_me, v_no, v_new, v_max);
        v_added := v_added + 1;
        v_outbid := v_lead.bidder_id;
        update horsegpt_lockbox.auction_leaders set bidder_id = v_me, max_cents = v_max where lot_id = p_lot;
      else
        -- the leader's maximum covers this bid: their proxy answers (ties go to the earlier bidder)
        insert into horsegpt.auction_bids (lot_id, bidder_id, bidder_no, amount_cents, max_cents)
        values (p_lot, v_me, v_no, p_amount_cents, v_max);
        v_added := v_added + 1;
        v_new := least(v_lead.max_cents, v_max + v_lot.increment_cents);
        insert into horsegpt.auction_bids (lot_id, bidder_id, bidder_no, amount_cents, is_proxy)
        values (p_lot, v_lead.bidder_id, v_lead_no, v_new, true);
        v_added := v_added + 1;
      end if;
    end if;
  end if;

  -- a hidden reserve: once the leader's maximum reaches it, the price jumps to the reserve (as at a live sale)
  select r.reserve_cents into v_reserve from horsegpt_lockbox.auction_reserves r where r.lot_id = p_lot;
  if v_reserve is not null and v_new < v_reserve
     and (select ld.max_cents from horsegpt_lockbox.auction_leaders ld where ld.lot_id = p_lot) >= v_reserve then
    v_new := v_reserve;
  end if;

  perform set_config('horsegpt.allow_auction_system', 'on', true);
  update horsegpt.auction_lots l
     set current_cents = v_new, bid_count = l.bid_count + v_added,
         ends_at = case when l.ends_at - now() < interval '2 minutes' then now() + interval '2 minutes' else l.ends_at end
   where l.id = p_lot
  returning * into v_lot;
  if v_lot.ends_at > v_a.ends_at then
    update horsegpt.auctions set ends_at = v_lot.ends_at where id = v_a.id;
  end if;
  perform set_config('horsegpt.allow_auction_system', 'off', true);

  if v_outbid is not null then
    perform horsegpt.notify(v_outbid, 'messages', 'auction_outbid', 'You were outbid', v_a.title,
                            '/auctions/' || v_a.id, null, 'auction_lot', p_lot);
  end if;
  return query select v_lot.current_cents,
    (select ld.bidder_id = v_me from horsegpt_lockbox.auction_leaders ld where ld.lot_id = p_lot),
    v_lot.ends_at, v_reserve is null or v_lot.current_cents >= v_reserve, v_lot.bid_count;
end $function$;

CREATE OR REPLACE FUNCTION horsegpt.project_create(p_name text, p_instructions text DEFAULT NULL::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_link uuid := horsegpt_lockbox.my_link(); v_id uuid;
begin
  if v_link is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  if (select count(*) from horsegpt_lockbox.projects p where p.link_id = v_link) >= horsegpt.setting_int('chat_projects_max', 200) then
    raise exception 'HG_PROJECT_LIMIT: % projects at most', horsegpt.setting_int('chat_projects_max', 200) using errcode = '54000';
  end if;
  insert into horsegpt_lockbox.projects (link_id, name, instructions)
  values (v_link, btrim(p_name), nullif(btrim(coalesce(p_instructions, '')), ''))
  returning id into v_id;
  return v_id;
end $function$;

CREATE OR REPLACE FUNCTION horsegpt.project_share(p_project uuid, p_member_no bigint, p_role text DEFAULT 'viewer'::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_link uuid := horsegpt_lockbox.my_link(); v_user uuid; v_their uuid;
begin
  if not exists (select 1 from horsegpt_lockbox.projects p where p.id = p_project and p.link_id = v_link) then
    raise exception 'Project not found' using errcode = '42501';
  end if;
  if p_role not in ('viewer', 'editor') then raise exception 'HG_BAD_ROLE: viewer or editor' using errcode = '22023'; end if;
  select a.user_id into v_user from horsegpt.accounts a where a.member_no = p_member_no and a.status = 'active';
  if v_user is null then raise exception 'HG_NOT_FOUND: no member with that number' using errcode = '22023'; end if;
  if v_user = (select auth.uid()) then raise exception 'HG_SELF: you already own this project' using errcode = '22023'; end if;
  if exists (select 1 from horsegpt.blocks b where (b.blocker = (select auth.uid()) and b.blocked = v_user)
                                              or (b.blocker = v_user and b.blocked = (select auth.uid()))) then
    raise exception 'HG_BLOCKED: you cannot share with this member' using errcode = '42501';
  end if;
  if (select count(*) from horsegpt_lockbox.project_members pm where pm.project_id = p_project) >= horsegpt.setting_int('chat_project_people_max', 25) then
    raise exception 'HG_MEMBER_LIMIT: % people per project', horsegpt.setting_int('chat_project_people_max', 25) using errcode = '54000';
  end if;
  select l.link_id into v_their from horsegpt_lockbox.links l where l.user_id = v_user;
  insert into horsegpt_lockbox.project_members (project_id, member_link, role) values (p_project, v_their, p_role)
  on conflict (project_id, member_link) do update set role = excluded.role;
end $function$;

CREATE OR REPLACE FUNCTION horsegpt.record_vote(p_fix uuid, p_vote text, p_note text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_me uuid := (select auth.uid()); f horsegpt.data_fixes%rowtype; v_rights smallint; v_animal uuid; v_new boolean;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  select * into f from horsegpt.data_fixes where id = p_fix;
  if not found or f.status <> 'open' then raise exception 'HG_NOT_OPEN: this claim is not open' using errcode = '22023'; end if;
  if f.reporter = v_me then raise exception 'HG_OWN_CLAIM: you cannot vote on your own claim' using errcode = '42501'; end if;
  v_rights := horsegpt._record_rights(v_me);
  if v_rights < 2 then
    raise exception 'HG_NOT_YET: voting opens after 14 days and 10 accepted uploads or fixes' using errcode = '42501';
  end if;
  v_animal := horsegpt.data_fix_animal(f.target_kind, f.target_id);
  if v_animal is not null and (horsegpt.can_edit_animal(v_animal) or horsegpt.has_animal_tie(v_animal)) then
    raise exception 'HG_RECUSED: you hold a role on this horse' using errcode = '42501';
  end if;
  if v_animal is not null and not horsegpt.can_view_animal(v_animal) then
    raise exception 'HG_NOT_FOUND' using errcode = '22023';
  end if;
  if p_vote not in ('agree', 'disagree', 'cant_tell') then raise exception 'HG_BAD_VOTE: agree, disagree or cant_tell' using errcode = '22023'; end if;
  if p_vote = 'disagree' and nullif(btrim(coalesce(p_note, '')), '') is null then
    raise exception 'HG_NOTE_NEEDED: say why you disagree' using errcode = '22023';
  end if;
  if v_rights < 4 and (select count(*) from horsegpt.record_votes v where v.voter = v_me and v.updated_at > now() - interval '1 day') >= horsegpt.setting_int('record_votes_per_day', 30) then
    raise exception 'HG_RATE_LIMIT: % votes a day', horsegpt.setting_int('record_votes_per_day', 30) using errcode = '54000';
  end if;
  v_new := not exists (select 1 from horsegpt.record_votes v where v.fix_id = p_fix and v.voter = v_me);
  insert into horsegpt.record_votes (fix_id, voter, vote, note, weight)
  values (p_fix, v_me, p_vote, nullif(left(btrim(coalesce(p_note, '')), 500), ''), case when v_rights >= 3 then 2 else 1 end)
  on conflict (fix_id, voter) do update set vote = excluded.vote, note = excluded.note, weight = excluded.weight, updated_at = now();
  if v_new then
    insert into horsegpt.data_fix_events (fix_id, action) values (p_fix, 'vote');
    insert into horsegpt.record_reputation (user_id, votes) values (v_me, 1)
    on conflict (user_id) do update set votes = horsegpt.record_reputation.votes + 1, updated_at = now();
  end if;
end $function$;

CREATE OR REPLACE FUNCTION horsegpt.rehoming_enquire(p_listing uuid, p_message text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_l horsegpt.rehoming_listings; v_id uuid; v_me uuid := (select auth.uid());
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  select * into v_l from horsegpt.rehoming_listings l where l.id = p_listing;
  if not found or horsegpt.blocked_either(v_l.owner_id) then raise exception 'HG_NOT_FOUND: no such horse' using errcode = '22023'; end if;
  if v_l.owner_id = v_me then raise exception 'HG_OWN_ITEM: this is your own listing' using errcode = '22023'; end if;
  if v_l.status = 'adopted' then raise exception 'HG_CLOSED: this horse has a home' using errcode = '22023'; end if;
  if char_length(btrim(coalesce(p_message, ''))) < 1 then raise exception 'HG_NOTE: write a short message' using errcode = '22023'; end if;
  if (select count(*) from horsegpt.rehoming_enquiries e where e.sender_id = v_me and e.created_at > now() - interval '1 day') >= horsegpt.setting_int('rehoming_messages_per_day', 30) then
    raise exception 'HG_LIMIT: % a day', horsegpt.setting_int('rehoming_messages_per_day', 30) using errcode = '54000';
  end if;
  insert into horsegpt.rehoming_enquiries (listing_id, message) values (p_listing, left(btrim(p_message), 1500))
  on conflict (listing_id, sender_id) do update set message = excluded.message
  returning id into v_id;
  perform horsegpt.notify(v_l.owner_id, 'messages', 'rehoming_enquiry', 'Someone asked about ' || v_l.horse_name,
    left(btrim(p_message), 200), '/community/rescue/' || v_l.id, v_me, 'rehoming', v_l.id);
  return v_id;
end $function$;

CREATE OR REPLACE FUNCTION horsegpt.service_share_invite(p_code text, p_email text)
 RETURNS TABLE(status text, invite_id uuid, invite_code text, email text, inviter_name text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_email text := lower(btrim(coalesce(p_email, ''))); v_sharer uuid; v_id uuid; v_code text;
begin
  select s.user_id into v_sharer from horsegpt.invite_share_links s
  where s.code = p_code and s.disabled_at is null and horsegpt.account_active(s.user_id);
  if v_sharer is null then return query select 'unknown'::text, null::uuid, null::text, null::text, null::text; return; end if;
  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or char_length(v_email) > 254 then
    return query select 'bad_email'::text, null::uuid, null::text, null::text, null::text; return;
  end if;
  if exists (select 1 from horsegpt.accounts a join auth.users u on u.id = a.user_id where lower(u.email) = v_email) then
    return query select 'member'::text, null::uuid, null::text, null::text, null::text; return;
  end if;
  if (select count(*) from horsegpt.invite_links i where i.created_by = v_sharer and i.created_at > now() - interval '1 day') >= horsegpt.setting_int('service_share_invites_per_day', 25)
     and not exists (select 1 from horsegpt.admins ad where ad.user_id = v_sharer) then
    return query select 'limit'::text, null::uuid, null::text, null::text, null::text; return;
  end if;
  -- same email asked again on the same link while a live invite exists: reuse it
  select i.id, i.code into v_id, v_code from horsegpt.invite_links i
  where i.created_by = v_sharer and i.invitee_email_hash = horsegpt.email_hash(v_email)
    and horsegpt.invite_status(i.code) = 'ok' limit 1;
  if v_id is null then
    insert into horsegpt.invite_links (created_by, label, invitee_email_hash, channel)
    values (v_sharer, 'Share link', horsegpt.email_hash(v_email), 'share') returning id, code into v_id, v_code;
    insert into horsegpt_lockbox.invite_contacts (invite_id, email) values (v_id, v_email);
    update horsegpt.invite_share_links set invites_made = invites_made + 1 where user_id = v_sharer;
  end if;
  return query select 'ok'::text, v_id, v_code, v_email,
    (select a.first_name || ' ' || left(a.last_name, 1) || '.' from horsegpt.accounts a where a.user_id = v_sharer);
end $function$;

CREATE OR REPLACE FUNCTION horsegpt.share_create(p_conversation uuid, p_message uuid DEFAULT NULL::uuid)
 RETURNS TABLE(id uuid, token text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
#variable_conflict use_column
declare v_link uuid := horsegpt_lockbox.my_link(); v_conv horsegpt_lockbox.conversations%rowtype;
        v_snap jsonb; v_at timestamptz; v_id uuid;
begin
  if v_link is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  select * into v_conv from horsegpt_lockbox.conversations c where c.id = p_conversation and c.link_id = v_link;
  if not found then raise exception 'Chat not found' using errcode = '42501'; end if;
  if v_conv.is_temporary then
    raise exception 'HG_TEMPORARY: temporary chats cannot be shared' using errcode = '22023';
  end if;
  if (select count(*) from horsegpt_lockbox.shared_links s where s.link_id = v_link and s.created_at > now() - interval '1 day') >= horsegpt.setting_int('chat_links_per_day', 50) then
    raise exception 'HG_SHARE_LIMIT: % share links a day', horsegpt.setting_int('chat_links_per_day', 50) using errcode = '54000';
  end if;
  if p_message is null then
    select jsonb_agg(jsonb_build_object('role', m.role, 'content', m.content, 'citations', m.citations) order by m.created_at)
      into v_snap from horsegpt_lockbox.messages m where m.conversation_id = p_conversation;
  else
    select m.created_at into v_at from horsegpt_lockbox.messages m
     where m.id = p_message and m.conversation_id = p_conversation and m.role = 'assistant';
    if v_at is null then raise exception 'HG_NOT_FOUND: answer not found' using errcode = '22023'; end if;
    select jsonb_agg(x.o order by x.at) into v_snap from (
      (select m.created_at as at, jsonb_build_object('role', m.role, 'content', m.content, 'citations', m.citations) as o
         from horsegpt_lockbox.messages m
        where m.conversation_id = p_conversation and m.role = 'user' and m.created_at <= v_at
        order by m.created_at desc limit 1)
      union all
      (select m.created_at, jsonb_build_object('role', m.role, 'content', m.content, 'citations', m.citations)
         from horsegpt_lockbox.messages m where m.id = p_message)) x;
  end if;
  if v_snap is null then raise exception 'HG_EMPTY: nothing to share yet' using errcode = '22023'; end if;
  insert into horsegpt_lockbox.shared_links (link_id, conversation_id, message_id, kind, title, snapshot)
  values (v_link, p_conversation, p_message, case when p_message is null then 'chat' else 'answer' end, v_conv.title, v_snap)
  returning shared_links.id into v_id;
  return query select s.id, s.token from horsegpt_lockbox.shared_links s where s.id = v_id;
end $function$;

CREATE OR REPLACE FUNCTION horsegpt.sport_result_submit(p_discipline text, p_event text, p_date date, p_location text, p_class text, p_place integer, p_horse text, p_rider text, p_extra_person text, p_score text, p_money numeric, p_source_url text, p_source_note text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_me uuid := auth.uid(); v_id uuid; v_url text := nullif(btrim(coalesce(p_source_url, '')), '');
        v_note text := nullif(btrim(coalesce(p_source_note, '')), '');
begin
  if v_me is null or not exists (select 1 from horsegpt.accounts a where a.user_id = v_me and a.status = 'active') then
    raise exception 'HG_NOT_MEMBER' using errcode = '42501';
  end if;
  if v_url is null and char_length(coalesce(v_note, '')) < 5 then
    raise exception 'HG_NEED_SOURCE: say where this result comes from (a link, or the program or paper it was printed in)' using errcode = '22023';
  end if;
  if (select count(*) from horsegpt.sport_result_uploads u where u.submitted_by = v_me and u.created_at > now() - interval '1 day') >= horsegpt.setting_int('typed_results_per_day', 50) then
    raise exception 'HG_LIMIT: % results a day; add the rest tomorrow', horsegpt.setting_int('typed_results_per_day', 50) using errcode = '54000';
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
end $function$;

CREATE OR REPLACE FUNCTION horsegpt.stallion_booking_request(p_stallion uuid, p_mare_animal uuid DEFAULT NULL::uuid, p_mare_name text DEFAULT NULL::text, p_mare_registry_id text DEFAULT NULL::text, p_method text DEFAULT NULL::text, p_season_year integer DEFAULT NULL::integer, p_note text DEFAULT NULL::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_me uuid := (select auth.uid()); v_owner uuid; v_name text; v_methods text[]; v_mare text; v_id uuid;
begin
  if v_me is null or not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  select a.owner_id, a.name, sd.methods into v_owner, v_name, v_methods
  from horsegpt.stallion_details sd join horsegpt.animals a on a.id = sd.animal_id
  where sd.animal_id = p_stallion and sd.accepting_bookings and a.visibility = 'members' and a.hidden_at is null
    and horsegpt.account_active(a.owner_id) and not horsegpt.blocked_either(a.owner_id);
  if v_owner is null then raise exception 'HG_NOT_FOUND: this stallion is not taking bookings' using errcode = '22023'; end if;
  if v_owner = v_me then raise exception 'HG_OWN_STALLION: add bookings to your own stallion from his page' using errcode = '22023'; end if;
  if p_mare_animal is not null then
    if not horsegpt.can_edit_animal(p_mare_animal) then
      raise exception 'HG_NOT_FOUND: mare not found' using errcode = '42501';
    end if;
    select a.name into v_mare from horsegpt.animals a where a.id = p_mare_animal;
  else
    v_mare := nullif(left(btrim(coalesce(p_mare_name, '')), 120), '');
    if v_mare is null then raise exception 'HG_BAD_MARE: pick your mare or type her name' using errcode = '22023'; end if;
  end if;
  if p_method is not null and (p_method not in ('live_cover', 'fresh_cooled', 'frozen', 'ai_on_farm', 'embryo_transfer', 'icsi')
       or (cardinality(v_methods) > 0 and not p_method = any (v_methods))) then
    raise exception 'HG_BAD_METHOD: this stallion does not offer that method' using errcode = '22023';
  end if;
  if (select count(*) from horsegpt.breedings b where b.created_by = v_me and b.created_at > now() - interval '1 day') >= horsegpt.setting_int('stallion_bookings_per_day', 20) then
    raise exception 'HG_RATE_LIMIT: % booking requests a day; try again tomorrow', horsegpt.setting_int('stallion_bookings_per_day', 20) using errcode = '54000';
  end if;
  insert into horsegpt.breedings (season_year, mare_animal_id, mare_registry_id, mare_name, stallion_animal_id, stallion_name,
    method, status, notes, created_by)
  values (coalesce(p_season_year, extract(year from now())::int), p_mare_animal,
          nullif(left(btrim(coalesce(p_mare_registry_id, '')), 80), ''), v_mare, p_stallion, v_name, p_method, 'booked',
          nullif(left(btrim(coalesce(p_note, '')), 2000), ''), v_me)
  returning id into v_id;
  perform horsegpt.notify(v_owner, 'messages', 'breeding_request', 'New breeding request for ' || v_name,
                          coalesce(v_mare, 'A mare'), '/breeding/stallion/' || p_stallion, v_me, 'breeding', v_id);
  return v_id;
end $function$;

CREATE OR REPLACE FUNCTION horsegpt.support_ticket_create(p_topic text, p_subject text, p_body text, p_error_id text DEFAULT NULL::text, p_page_url text DEFAULT NULL::text, p_screenshot_path text DEFAULT NULL::text, p_conversation uuid DEFAULT NULL::uuid, p_about_child boolean DEFAULT false)
 RETURNS TABLE(id uuid, ticket_no bigint, due_at timestamp with time zone)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
#variable_conflict use_column
declare v_me uuid := (select auth.uid()); v_id uuid;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  if (select count(*) from horsegpt.support_tickets t where t.user_id = v_me and t.created_at > now() - interval '1 day') >= horsegpt.setting_int('support_questions_per_day', 10) then
    raise exception 'HG_TICKET_LIMIT: % messages to support a day; email support@horsegpt.com', horsegpt.setting_int('support_questions_per_day', 10) using errcode = '54000';
  end if;
  insert into horsegpt.support_tickets (user_id, topic, subject, via, error_id, page_url, screenshot_path, conversation_id,
                                        about_child, due_at)
  values (v_me, p_topic, btrim(p_subject), case when p_conversation is null then 'app' else 'chat' end,
          nullif(btrim(coalesce(p_error_id, '')), ''), nullif(btrim(coalesce(p_page_url, '')), ''),
          nullif(btrim(coalesce(p_screenshot_path, '')), ''), p_conversation, coalesce(p_about_child, false),
          horsegpt.add_business_days(now(), 2))
  returning support_tickets.id into v_id;
  insert into horsegpt.support_messages (ticket_id, author_id, body) values (v_id, v_me, btrim(p_body));
  return query select t.id, t.ticket_no, t.due_at from horsegpt.support_tickets t where t.id = v_id;
end $function$;

CREATE OR REPLACE FUNCTION horsegpt.team_request_join(p_profile uuid, p_role text, p_asked_as text DEFAULT NULL::text, p_note text DEFAULT NULL::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_me uuid := (select auth.uid()); p horsegpt.profiles%rowtype; v_id uuid; v_name text; a record;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  if p_role not in ('admin', 'staff', 'client', 'vet', 'viewer') then raise exception 'HG_BAD_ROLE' using errcode = '22023'; end if;
  select * into p from horsegpt.profiles where id = p_profile;
  if not found or p.hidden_at is not null or p.kind not in ('farm', 'business', 'trainer', 'producer', 'organization', 'event')
     or horsegpt.blocked_either(p.owner_id) then
    raise exception 'HG_NOT_FOUND: page not found' using errcode = '22023';
  end if;
  if p.owner_id = v_me or exists (select 1 from horsegpt.org_members m where m.profile_id = p_profile and m.user_id = v_me) then
    raise exception 'HG_ALREADY: you are already on this team' using errcode = '22023';
  end if;
  if (select count(*) from horsegpt.team_join_requests r where r.user_id = v_me and r.created_at > now() - interval '1 day') >= horsegpt.setting_int('team_join_requests_per_day', 20) then
    raise exception 'HG_TOO_MANY: try again tomorrow' using errcode = '22023';
  end if;
  update horsegpt.team_join_requests r
     set role = p_role, asked_as = nullif(left(btrim(coalesce(p_asked_as, '')), 40), ''), note = nullif(left(btrim(coalesce(p_note, '')), 300), '')
   where r.profile_id = p_profile and r.user_id = v_me and r.status = 'pending'
  returning r.id into v_id;
  if v_id is not null then return v_id; end if;
  insert into horsegpt.team_join_requests (profile_id, user_id, role, asked_as, note)
  values (p_profile, v_me, p_role, nullif(left(btrim(coalesce(p_asked_as, '')), 40), ''), nullif(left(btrim(coalesce(p_note, '')), 300), ''))
  returning id into v_id;
  v_name := horsegpt.display_name(v_me);
  for a in select p.owner_id as uid union select m.user_id from horsegpt.org_members m
            where m.profile_id = p_profile and m.status = 'active' and m.role = 'admin' loop
    perform horsegpt.notify(a.uid, 'account', 'team_request', v_name || ' asked to join ' || p.name,
                            nullif(left(btrim(coalesce(p_note, '')), 300), ''), '/needs-you', v_me, 'profile', p_profile);
  end loop;
  return v_id;
end $function$;

CREATE OR REPLACE FUNCTION horsegpt.upload_create(p_file_path text, p_mime text, p_size bigint, p_sha256 text, p_file_name text DEFAULT NULL::text, p_kind_hint text DEFAULT NULL::text, p_animal_id uuid DEFAULT NULL::uuid, p_visibility text DEFAULT 'private'::text, p_batch_id uuid DEFAULT NULL::uuid, p_source text DEFAULT 'other'::text)
 RETURNS TABLE(upload_id uuid, duplicate boolean, first_added_at timestamp with time zone)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_me uuid := (select auth.uid()); v_dup horsegpt.uploads%rowtype; v_id uuid;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  select * into v_dup from horsegpt.uploads u where u.owner_id = v_me and u.file_sha256 = lower(btrim(p_sha256));
  if found and v_dup.status <> 'undone' then
    perform horsegpt.records_log(v_dup.id, null, 'duplicate', null, null, null);
    return query select v_dup.id, true, v_dup.created_at;
    return;
  end if;
  if not horsegpt.is_admin() and (
       select count(*) from horsegpt.uploads u where u.owner_id = v_me and u.created_at > now() - interval '1 day') >= horsegpt.setting_int('uploads_per_day', 200) then
    raise exception 'HG_UPLOAD_LIMIT: % files a day; try again tomorrow', horsegpt.setting_int('uploads_per_day', 200) using errcode = '54000';
  end if;
  if p_kind_hint is not null and not exists (select 1 from horsegpt.record_types t where t.code = p_kind_hint) then
    raise exception 'HG_BAD_KIND: unknown record type' using errcode = '22023';
  end if;
  if found then
    -- an undone upload of the same file: read it again from scratch
    update horsegpt.uploads set status = 'queued', undone_at = null, saved_at = null, file_path = p_file_path,
           animal_id = coalesce(p_animal_id, animal_id), retake_tip = null
     where id = v_dup.id;
    v_id := v_dup.id;
  else
    insert into horsegpt.uploads (owner_id, file_path, file_name, mime_type, size_bytes, file_sha256, kind_hint,
                                  animal_id, visibility, batch_id, source)
    values (v_me, p_file_path, nullif(left(btrim(coalesce(p_file_name, '')), 200), ''), p_mime, p_size,
            lower(btrim(p_sha256)), p_kind_hint, p_animal_id, coalesce(p_visibility, 'private'), p_batch_id,
            case when p_source in ('chat', 'horse_page', 'area', 'camera', 'share_sheet', 'drop', 'import', 'other')
                 then p_source else 'other' end)
    returning id into v_id;
  end if;
  insert into horsegpt.extraction_jobs (upload_id, owner_id) values (v_id, v_me);
  perform horsegpt.records_log(v_id, null, 'created', null, p_mime, null);
  return query select v_id, false, (select u.created_at from horsegpt.uploads u where u.id = v_id);
end $function$;

CREATE OR REPLACE FUNCTION horsegpt.claim_page(p_page uuid, p_proof text, p_note text DEFAULT NULL::text)
 RETURNS TABLE(claim_id uuid, website_code text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_me uuid := (select auth.uid()); v_page horsegpt.profiles%rowtype; v_id uuid; v_code text;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  if not horsegpt.is_admin() and (select count(*) from horsegpt.page_claims c
       where c.claimant = v_me and c.created_at > now() - interval '1 day') >= horsegpt.setting_int('page_claims_per_day', 5) then
    raise exception 'HG_CLAIM_LIMIT: % claims a day; try again tomorrow', horsegpt.setting_int('page_claims_per_day', 5) using errcode = '54000';
  end if;
  select * into v_page from horsegpt.profiles p where p.id = p_page;
  if not found or v_page.visibility = 'private' or v_page.hidden_at is not null then
    raise exception 'HG_NOT_FOUND: page not found' using errcode = '22023';
  end if;
  if v_page.claim_status not in ('unclaimed', 'pending') then
    raise exception 'HG_ALREADY_CLAIMED: this page already has an owner; contact support' using errcode = '22023';
  end if;
  if p_proof not in ('domain_email', 'public_phone', 'website_code', 'record_match', 'this_is_me') then
    raise exception 'HG_BAD_PROOF: pick how you will prove it' using errcode = '22023';
  end if;
  if p_proof = 'website_code' then
    if v_page.website is null then
      raise exception 'HG_NO_WEBSITE: this page has no website; pick another proof' using errcode = '22023';
    end if;
    v_code := 'horsegpt-verify-' || encode(extensions.gen_random_bytes(10), 'hex');
  end if;
  insert into horsegpt.page_claims (page_id, claimant, proof_kind, proof_note, website_code)
  values (p_page, v_me, p_proof, nullif(left(btrim(coalesce(p_note, '')), 1000), ''), v_code)
  on conflict (page_id, claimant) where status = 'pending' do nothing
  returning id into v_id;
  if v_id is null then
    raise exception 'HG_CLAIM_OPEN: you already have a claim waiting on this page' using errcode = '23505';
  end if;
  perform set_config('horsegpt.allow_page_admin', 'on', true);
  update horsegpt.profiles set claim_status = 'pending' where id = p_page and claim_status = 'unclaimed';
  perform set_config('horsegpt.allow_page_admin', 'off', true);
  return query select v_id, v_code;
end $function$;

CREATE OR REPLACE FUNCTION horsegpt.service_directory_claim(p_user uuid, p_page uuid, p_phone_matched boolean, p_numbers_on_file integer, p_code text DEFAULT NULL::text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_page horsegpt.profiles%rowtype; v_claim uuid; v_phone_ok boolean; v_invite uuid; v_note text;
begin
  if p_user is null or not exists (select 1 from horsegpt.accounts a where a.user_id = p_user) then
    raise exception 'HG_NOT_MEMBER' using errcode = '42501';
  end if;
  v_phone_ok := exists (select 1 from auth.users u where u.id = p_user and u.phone is not null and u.phone_confirmed_at is not null);
  if not v_phone_ok then
    raise exception 'HG_PHONE_NOT_VERIFIED: add and confirm your cell phone first' using errcode = '42501';
  end if;
  if (select count(*) from horsegpt.page_claims c where c.claimant = p_user and c.created_at > now() - interval '1 day') >= horsegpt.setting_int('page_claims_per_day', 5) then
    raise exception 'HG_CLAIM_LIMIT: % claims a day; try again tomorrow', horsegpt.setting_int('page_claims_per_day', 5) using errcode = '54000';
  end if;
  select * into v_page from horsegpt.profiles p where p.id = p_page for update;
  if not found or v_page.directory_ref is null or v_page.hidden_at is not null then
    raise exception 'HG_NOT_FOUND: page not found' using errcode = '22023';
  end if;
  if v_page.claim_status not in ('unclaimed', 'pending') then
    raise exception 'HG_ALREADY_CLAIMED: this business already has an owner; ask to be added instead' using errcode = '22023';
  end if;
  if p_code is not null then
    update horsegpt.directory_claim_invites i set used_at = now(), used_by = p_user
     where i.token_hash = encode(extensions.digest(p_code, 'sha256'), 'hex') and i.listing_id = v_page.directory_ref
       and i.used_at is null and i.expires_at > now()
    returning i.id into v_invite;
  end if;
  v_note := case when p_phone_matched then 'Verified phone matches one of ' || coalesce(p_numbers_on_file, 0) || ' listed number(s)'
                 else 'Verified phone is not a listed number' end
            || case when v_invite is not null then '; came from a claim invite' else '' end;
  insert into horsegpt.page_claims (page_id, claimant, proof_kind, proof_note)
  values (p_page, p_user, 'public_phone', v_note)
  on conflict (page_id, claimant) where status = 'pending' do nothing
  returning id into v_claim;
  if v_claim is null then
    raise exception 'HG_CLAIM_OPEN: you already have a claim waiting on this business' using errcode = '23505';
  end if;
  if coalesce(p_phone_matched, false) and coalesce(p_numbers_on_file, 0) between 1 and 3 then
    perform horsegpt.approve_claim_internal(v_claim, false, null, 'Approved automatically: ' || v_note);
    return 'approved';
  end if;
  perform set_config('horsegpt.allow_page_admin', 'on', true);
  update horsegpt.profiles set claim_status = 'pending' where id = p_page and claim_status = 'unclaimed';
  perform set_config('horsegpt.allow_page_admin', 'off', true);
  return 'pending';
end $function$;

CREATE OR REPLACE FUNCTION horsegpt.service_registry_claim(p_user uuid, p_kind text, p_slug text, p_name text, p_role text, p_phone_matched boolean, p_email_matched boolean, p_contacts_on_file integer, p_record_role text, p_member_note text DEFAULT NULL::text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_id uuid; v_proof text; v_note text; v_auto boolean := false; v_owners integer; o record;
begin
  if p_user is null or not exists (select 1 from horsegpt.accounts a where a.user_id = p_user and a.status = 'active') then
    raise exception 'HG_NOT_MEMBER' using errcode = '42501';
  end if;
  if not exists (select 1 from auth.users u where u.id = p_user and u.phone is not null and u.phone_confirmed_at is not null) then
    raise exception 'HG_PHONE_NOT_VERIFIED: add and confirm your cell phone first' using errcode = '42501';
  end if;
  if p_kind not in ('person', 'horse') or coalesce(p_slug, '') !~ '^[a-f0-9]{12}$' then raise exception 'HG_BAD_PAGE' using errcode = '22023'; end if;
  if (p_kind = 'person') <> (p_role = 'self') or p_role not in ('self', 'owner', 'breeder', 'trainer', 'rider') then
    raise exception 'HG_BAD_ROLE' using errcode = '22023';
  end if;
  if char_length(btrim(coalesce(p_name, ''))) not between 1 and 200 then raise exception 'HG_BAD_PAGE' using errcode = '22023'; end if;
  if (select count(*) from horsegpt.registry_claims c where c.claimant = p_user and c.created_at > now() - interval '1 day') >= horsegpt.setting_int('registry_claims_per_day', 5) then
    raise exception 'HG_CLAIM_LIMIT: % claims a day; try again tomorrow', horsegpt.setting_int('registry_claims_per_day', 5) using errcode = '54000';
  end if;
  if exists (select 1 from horsegpt.registry_links l where l.kind = p_kind and l.slug = p_slug and l.user_id = p_user
               and l.status = 'active' and l.role = p_role) then
    raise exception 'HG_ALREADY_YOURS' using errcode = '22023';
  end if;
  if p_kind = 'person' and exists (select 1 from horsegpt.registry_links l where l.kind = 'person' and l.slug = p_slug
                                     and l.status = 'active' and l.role = 'self' and l.user_id <> p_user) then
    -- someone already holds it: the claim goes to an admin (it may be a mix-up of two people with one name)
    v_owners := 1;
  else
    select count(*) into v_owners from horsegpt.registry_links l where l.kind = p_kind and l.slug = p_slug
      and l.status = 'active' and l.role in ('self', 'owner');
  end if;

  v_proof := case when coalesce(p_phone_matched, false) then 'phone_match'
                  when coalesce(p_email_matched, false) then 'email_match'
                  when p_kind = 'horse' and p_record_role in ('owner', 'breeder', 'stallion_owner') then 'record_match'
                  else 'review' end;
  v_note := case v_proof
      when 'phone_match' then 'Verified phone matches a contact on file (' || coalesce(p_contacts_on_file, 0) || ' on file)'
      when 'email_match' then 'Confirmed email matches a contact on file (' || coalesce(p_contacts_on_file, 0) || ' on file)'
      when 'record_match' then 'Member holds the person page the records list as this horse''s ' || replace(p_record_role, '_', ' ')
      else 'No contact on file matched (' || coalesce(p_contacts_on_file, 0) || ' on file); needs a review' end
    || case when v_owners > 0 then '; page already has ' || v_owners || ' member(s) linked' else '' end;
  v_auto := v_owners = 0 and (
              (v_proof in ('phone_match', 'email_match') and coalesce(p_contacts_on_file, 0) between 1 and 3)
           or (v_proof = 'record_match' and p_role in ('owner', 'breeder')));

  insert into horsegpt.registry_claims (kind, slug, page_name, claimant, role, proof_kind, proof_note, member_note)
  values (p_kind, p_slug, left(btrim(p_name), 200), p_user, p_role, v_proof, v_note,
          nullif(left(btrim(coalesce(p_member_note, '')), 500), ''))
  on conflict (kind, slug, claimant) where status = 'pending' do nothing
  returning id into v_id;
  if v_id is null then raise exception 'HG_CLAIM_OPEN: you already have a claim waiting on this page' using errcode = '23505'; end if;

  if v_auto then
    perform horsegpt.registry_link_internal(v_id, null, 'Approved automatically: ' || v_note);
    return 'approved';
  end if;
  -- tell the members who already hold this horse page: they can say yes or no
  if p_kind = 'horse' then
    for o in select distinct l.user_id from horsegpt.registry_links l where l.kind = 'horse' and l.slug = p_slug
               and l.status = 'active' and l.role = 'owner' and l.user_id <> p_user loop
      perform horsegpt.notify(o.user_id, 'account', 'claim_request', 'A member asked to be added to ' || left(btrim(p_name), 120),
        'Say yes or no on the horse page.', '/horse/' || p_slug, p_user, 'registry_claim', v_id);
    end loop;
  end if;
  return 'pending';
end $function$;

CREATE OR REPLACE FUNCTION horsegpt.create_invite(p_email text, p_label text DEFAULT NULL::text, p_channel text DEFAULT 'copy'::text)
 RETURNS TABLE(id uuid, code text, expires_at timestamp with time zone)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_email text := lower(btrim(p_email)); v_id uuid;
begin
  if not horsegpt.is_member() then
    raise exception 'Sign in first' using errcode = '42501';
  end if;
  if not horsegpt.is_admin() and (
       select count(*) from horsegpt.invite_links i
       where i.created_by = (select auth.uid()) and i.created_at > now() - interval '1 day') >= horsegpt.setting_int('invites_per_day', 25) then
    raise exception 'HG_INVITE_LIMIT: % invites a day; try again tomorrow', horsegpt.setting_int('invites_per_day', 25) using errcode = '54000';
  end if;
  if v_email is null or v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'HG_BAD_EMAIL: type the email of the person you are inviting' using errcode = '22023';
  end if;
  if horsegpt.is_admin()
     and exists (select 1 from horsegpt.accounts a join auth.users u on u.id = a.user_id where lower(u.email) = v_email) then
    raise exception 'HG_ALREADY_MEMBER: that email already has an account' using errcode = '23505';
  end if;
  insert into horsegpt.invite_links (created_by, label, invitee_email_hash, channel)
  values ((select auth.uid()), nullif(btrim(p_label), ''), horsegpt.email_hash(v_email),
          case when p_channel in ('copy', 'text', 'email', 'qr', 'other') then p_channel else 'other' end)
  returning invite_links.id into v_id;
  insert into horsegpt_lockbox.invite_contacts (invite_id, email) values (v_id, v_email);
  return query select i.id, i.code, i.expires_at from horsegpt.invite_links i where i.id = v_id;
end $function$;

CREATE OR REPLACE FUNCTION horsegpt.create_phone_invite(p_phone text, p_label text DEFAULT NULL::text, p_channel text DEFAULT 'text'::text)
 RETURNS TABLE(id uuid, code text, expires_at timestamp with time zone)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_phone text := horsegpt.phone_e164(p_phone); v_id uuid;
begin
  if not horsegpt.is_member() then
    raise exception 'Sign in first' using errcode = '42501';
  end if;
  if not horsegpt.is_admin() and (
       select count(*) from horsegpt.invite_links i
       where i.created_by = (select auth.uid()) and i.created_at > now() - interval '1 day') >= horsegpt.setting_int('invites_per_day', 25) then
    raise exception 'HG_INVITE_LIMIT: % invites a day; try again tomorrow', horsegpt.setting_int('invites_per_day', 25) using errcode = '54000';
  end if;
  if not horsegpt.phone_valid(p_phone) then
    raise exception 'HG_BAD_PHONE: type the cell number of the person you are inviting, with area code' using errcode = '22023';
  end if;
  if horsegpt.is_admin()
     and exists (select 1 from auth.users u where u.phone = substr(v_phone, 2)) then
    raise exception 'HG_ALREADY_MEMBER: that number already has an account' using errcode = '23505';
  end if;
  insert into horsegpt.invite_links (created_by, label, invitee_phone_hash, channel)
  values ((select auth.uid()), nullif(btrim(p_label), ''), horsegpt.phone_hash(v_phone),
          case when p_channel in ('copy', 'text', 'email', 'qr', 'other', 'share') then p_channel else 'other' end)
  returning invite_links.id into v_id;
  insert into horsegpt_lockbox.invite_contacts (invite_id, phone) values (v_id, v_phone);
  return query select i.id, i.code, i.expires_at from horsegpt.invite_links i where i.id = v_id;
end $function$;

CREATE OR REPLACE FUNCTION horsegpt.fact_add(p_subject_kind text, p_subject_id uuid, p_field text, p_value text, p_source_kind text DEFAULT 'user'::text, p_source_ref text DEFAULT NULL::text, p_quote text DEFAULT NULL::text, p_confidence numeric DEFAULT NULL::numeric)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_id uuid;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  if p_source_kind not in ('user', 'web') then
    raise exception 'HG_BAD_SOURCE: members add typed or web facts only' using errcode = '22023';
  end if;
  if p_subject_kind = 'animal' and not exists (select 1 from horsegpt.animals a where a.id = p_subject_id
       and (a.owner_id = (select auth.uid()) or (a.visibility = 'members' and a.hidden_at is null))) then
    raise exception 'HG_NOT_FOUND: that horse was not found' using errcode = '22023';
  end if;
  if (select count(*) from horsegpt.facts f where f.created_by = (select auth.uid())
        and f.created_at > now() - interval '1 day' and f.source_kind in ('user', 'web')) >= horsegpt.setting_int('typed_facts_per_day', 500) then
    raise exception 'HG_FACT_LIMIT: % facts a day; try again tomorrow', horsegpt.setting_int('typed_facts_per_day', 500) using errcode = '54000';
  end if;
  insert into horsegpt.facts (subject_kind, subject_id, field, value, source_kind, source_ref, quote, confidence,
                              created_by, confirmed_by, confirmed_at)
  values (p_subject_kind, p_subject_id, lower(btrim(p_field)), btrim(p_value), p_source_kind, p_source_ref,
          left(p_quote, 1000), p_confidence, (select auth.uid()), (select auth.uid()), now())
  returning id into v_id;
  return v_id;
end $function$;

CREATE OR REPLACE FUNCTION horsegpt.fact_dispute(p_fact uuid, p_reason text, p_evidence_url text DEFAULT NULL::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_me uuid := (select auth.uid()); f horsegpt.known_facts%rowtype; v_id uuid;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  select * into f from horsegpt.known_facts k where k.id = p_fact for update;
  if not found or not (horsegpt.is_admin()
                       or horsegpt.known_fact_visible(f.status, f.subject_kind, f.subject_ref, f.animal_id, f.event_id,
                                                      f.rider_profile_id)) then
    raise exception 'HG_NOT_FOUND: no such fact' using errcode = '22023';
  end if;
  if f.status = 'retired' then raise exception 'HG_NOT_FOUND: no such fact' using errcode = '22023'; end if;
  if char_length(btrim(coalesce(p_reason, ''))) < 3 then
    raise exception 'HG_REASON: say why the fact is wrong' using errcode = '22023';
  end if;
  if exists (select 1 from horsegpt.fact_disputes d where d.fact_id = p_fact and d.opened_by = v_me and d.status = 'open') then
    raise exception 'HG_ALREADY_OPEN: you already have an open dispute on this fact' using errcode = '23505';
  end if;
  if not horsegpt.is_admin() and (select count(*) from horsegpt.fact_disputes d
       where d.opened_by = v_me and d.created_at > now() - interval '1 day') >= horsegpt.setting_int('record_disputes_per_day', 20) then
    raise exception 'HG_DISPUTE_LIMIT: % disputes a day', horsegpt.setting_int('record_disputes_per_day', 20) using errcode = '54000';
  end if;
  insert into horsegpt.fact_disputes (fact_id, opened_by, reason, evidence_url, fact_status_before)
  values (p_fact, v_me, btrim(p_reason), nullif(btrim(coalesce(p_evidence_url, '')), ''), f.status)
  returning id into v_id;
  if f.status <> 'disputed' then
    perform set_config('horsegpt.fact_reason', 'member dispute ' || v_id::text, true);
    update horsegpt.known_facts k set status = 'disputed' where k.id = p_fact;
    perform set_config('horsegpt.fact_reason', '', true);
  end if;
  return v_id;
end $function$;

CREATE OR REPLACE FUNCTION horsegpt.wiki_challenge(p_fact uuid, p_reason text, p_proposed_value text DEFAULT NULL::text, p_evidence_url text DEFAULT NULL::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_me uuid := (select auth.uid()); f horsegpt.known_facts%rowtype; v_id uuid;
        v_val text := nullif(btrim(coalesce(p_proposed_value, '')), '');
        v_url text := nullif(btrim(coalesce(p_evidence_url, '')), '');
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  select * into f from horsegpt.known_facts k where k.id = p_fact for update;
  if not found or f.status = 'retired'
     or not (horsegpt.is_admin()
             or horsegpt.known_fact_visible(f.status, f.subject_kind, f.subject_ref, f.animal_id, f.event_id, f.rider_profile_id)) then
    raise exception 'HG_NOT_FOUND: no such fact' using errcode = '22023';
  end if;
  if char_length(btrim(coalesce(p_reason, ''))) < 3 then
    raise exception 'HG_REASON: say why the fact is wrong' using errcode = '22023';
  end if;
  if v_val is not null and lower(v_val) = lower(btrim(f.value)) then
    raise exception 'HG_SAME_VALUE: that is the value we already show' using errcode = '22023';
  end if;
  if v_url is not null and (v_url !~ '^https?://[^ ]+$' or char_length(v_url) > 1000) then
    raise exception 'HG_BAD_URL: the proof link must start with http:// or https://' using errcode = '22023';
  end if;
  if exists (select 1 from horsegpt.fact_disputes d where d.fact_id = p_fact and d.opened_by = v_me and d.status = 'open') then
    raise exception 'HG_ALREADY_OPEN: you already sent a correction for this fact' using errcode = '23505';
  end if;
  if not horsegpt.is_admin() and (select count(*) from horsegpt.fact_disputes d
       where d.opened_by = v_me and d.created_at > now() - interval '1 day') >= horsegpt.setting_int('record_disputes_per_day', 20) then
    raise exception 'HG_DISPUTE_LIMIT: % corrections a day', horsegpt.setting_int('record_disputes_per_day', 20) using errcode = '54000';
  end if;
  insert into horsegpt.fact_disputes (fact_id, opened_by, reason, evidence_url, fact_status_before, proposed_value)
  values (p_fact, v_me, left(btrim(p_reason), 1000), v_url, f.status, left(v_val, 1000))
  returning id into v_id;
  -- A higher-level source is not marked disputed by a member's word alone: it needs a proof link.
  if f.status <> 'disputed' and (f.trust_level <= 3 or v_url is not null) then
    perform set_config('horsegpt.fact_reason', 'member correction ' || v_id::text, true);
    update horsegpt.known_facts k set status = 'disputed' where k.id = p_fact;
    perform set_config('horsegpt.fact_reason', '', true);
  end if;
  return v_id;
end $function$;

CREATE OR REPLACE FUNCTION horsegpt.guard_job_posts()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_internal boolean := coalesce(current_setting('horsegpt.job_internal', true), 'off') = 'on';
        v_admin boolean := horsegpt.is_admin();
begin
  if tg_op = 'INSERT' then
    if new.hidden_at is not null or new.hidden_by is not null or new.report_count <> 0 then
      raise exception 'That field cannot be set' using errcode = '42501';
    end if;
    if not horsegpt.is_confirmed_adult(new.poster_id) then
      raise exception 'HG_ADULTS_ONLY: job posts are for members 18 or older' using errcode = '42501';
    end if;
    if not v_admin and (select count(*) from horsegpt.job_posts j
                        where j.poster_id = new.poster_id and j.created_at > now() - interval '1 day') >= horsegpt.setting_int('job_posts_per_day', 5) then
      raise exception 'HG_JOB_LIMIT: % job posts a day', horsegpt.setting_int('job_posts_per_day', 5) using errcode = '54000';
    end if;
  else
    if new.poster_id is distinct from old.poster_id or new.created_at is distinct from old.created_at then
      raise exception 'That field cannot be changed' using errcode = '42501';
    end if;
    if (new.hidden_at is distinct from old.hidden_at or new.hidden_by is distinct from old.hidden_by
        or new.report_count is distinct from old.report_count) and not v_admin and not v_internal then
      raise exception 'Only an admin can change that' using errcode = '42501';
    end if;
  end if;
  if new.profile_id is not null and (tg_op = 'INSERT' or new.profile_id is distinct from old.profile_id)
     and not exists (select 1 from horsegpt.profiles p where p.id = new.profile_id and p.owner_id = new.poster_id and not p.is_minor) then
    raise exception 'HG_NOT_YOUR_PAGE: post for a page you own' using errcode = '42501';
  end if;
  if (tg_op = 'INSERT' or new.expires_on is distinct from old.expires_on)
     and not v_internal and (new.expires_on < current_date or new.expires_on > current_date + 90) then
    raise exception 'HG_JOB_EXPIRY: pick an end date within 90 days' using errcode = '22023';
  end if;
  if (tg_op = 'INSERT' or new.description is distinct from old.description or new.title is distinct from old.title
      or new.pay_text is distinct from old.pay_text)
     and (concat_ws(' ', new.title, new.description, new.pay_text) ~* '[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}'
          or concat_ws(' ', new.title, new.description, new.pay_text) ~ '\(?[0-9]{3}\)?[ .-]?[0-9]{3}[ .-]?[0-9]{4}') then
    raise exception 'HG_NO_CONTACT: leave out phone numbers and emails; people answer by HorseGPT message' using errcode = '22023';
  end if;
  if new.hidden_at is not null and new.hidden_by is null and v_admin then new.hidden_by := (select auth.uid()); end if;
  if new.hidden_at is null then new.hidden_by := null; end if;
  return new;
end $function$;

CREATE OR REPLACE FUNCTION horsegpt.research_request(p_subject_kind text, p_subject_ref text, p_question text, p_conversation uuid DEFAULT NULL::uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_me uuid := (select auth.uid()); v_id uuid;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  if not horsegpt.is_admin() and (select count(*) from horsegpt.research_jobs r
       where r.asked_by = v_me and r.created_at > now() - interval '1 day') >= horsegpt.setting_int('research_requests_per_day', 20) then
    raise exception 'HG_RESEARCH_LIMIT: % research requests a day', horsegpt.setting_int('research_requests_per_day', 20) using errcode = '54000';
  end if;
  insert into horsegpt.research_jobs (asked_by, conversation_id, subject_kind, subject_ref, question)
  values (v_me, p_conversation, p_subject_kind, nullif(btrim(coalesce(p_subject_ref, '')), ''), btrim(p_question))
  returning id into v_id;
  return v_id;
end $function$;

CREATE OR REPLACE FUNCTION horsegpt.service_request_create(p_kind text, p_subject text, p_body text, p_details jsonb DEFAULT '{}'::jsonb)
 RETURNS TABLE(request_id uuid, ticket_id uuid, ticket_no bigint, due_at timestamp with time zone)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
#variable_conflict use_column
declare v_me uuid := (select auth.uid()); t record; v_id uuid;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  if p_kind not in ('entry_service', 'custom_software') then raise exception 'HG_BAD_KIND: unknown service' using errcode = '22023'; end if;
  if char_length(btrim(coalesce(p_body, ''))) < 10 then raise exception 'HG_EMPTY: tell us a bit more' using errcode = '22023'; end if;
  if (select count(*) from horsegpt.service_requests s where s.user_id = v_me and s.created_at > now() - interval '1 day') >= horsegpt.setting_int('service_requests_per_day', 5) then
    raise exception 'HG_SERVICE_LIMIT: % requests a day', horsegpt.setting_int('service_requests_per_day', 5) using errcode = '54000';
  end if;
  select * into t from horsegpt.support_ticket_create('other',
    left((case p_kind when 'entry_service' then 'Entry service: ' else 'Custom software: ' end) || btrim(coalesce(p_subject, 'request')), 160),
    left(btrim(p_body), 8000), null, case p_kind when 'entry_service' then '/services/entries' else '/services/custom' end);
  insert into horsegpt.service_requests (user_id, kind, ticket_id, details)
  values (v_me, p_kind, t.id, case when jsonb_typeof(p_details) = 'object' then p_details else '{}'::jsonb end)
  returning id into v_id;
  return query select v_id, t.id, t.ticket_no, t.due_at;
end $function$;

CREATE OR REPLACE FUNCTION horsegpt.submit_legal_request(p_kind text, p_email text, p_payload jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_id uuid; v_recent int;
begin
  if not horsegpt_lockbox.rate_ok('submit_legal_request:ip', horsegpt_lockbox.client_ip(), 10, interval '1 hour') then
    raise exception 'HG_LEGAL_LIMIT: too many requests from this email today' using errcode = 'P0001';
  end if;
  if p_kind not in ('privacy', 'copyright', 'correction', 'parent') then
    raise exception 'HG_LEGAL_KIND' using errcode = 'P0001';
  end if;
  if p_email is null or p_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or length(p_email) > 200 then
    raise exception 'HG_LEGAL_EMAIL' using errcode = 'P0001';
  end if;
  if p_payload is null or jsonb_typeof(p_payload) <> 'object' or pg_column_size(p_payload) >= 16000 then
    raise exception 'HG_LEGAL_PAYLOAD' using errcode = 'P0001';
  end if;
  select count(*) into v_recent from horsegpt.legal_requests
    where lower(email) = lower(p_email) and created_at > now() - interval '1 day';
  if v_recent >= horsegpt.setting_int('legal_requests_per_day', 5) then
    raise exception 'HG_LEGAL_LIMIT: too many requests from this email today' using errcode = 'P0001';
  end if;
  insert into horsegpt.legal_requests (kind, email, payload, submitted_by)
  values (p_kind, lower(p_email), p_payload, auth.uid())
  returning id into v_id;
  return v_id;
end $function$;

CREATE OR REPLACE FUNCTION horsegpt.support_ticket_reply(p_ticket uuid, p_body text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_me uuid := (select auth.uid()); v_id uuid;
begin
  if not horsegpt.is_member() or not exists (select 1 from horsegpt.support_tickets t where t.id = p_ticket and t.user_id = v_me) then
    raise exception 'Ticket not found' using errcode = '42501';
  end if;
  if (select count(*) from horsegpt.support_messages m join horsegpt.support_tickets t on t.id = m.ticket_id
       where t.user_id = v_me and m.author_id = v_me and m.created_at > now() - interval '1 day') >= horsegpt.setting_int('support_replies_per_day', 50) then
    raise exception 'HG_TICKET_LIMIT: too many messages today' using errcode = '54000';
  end if;
  insert into horsegpt.support_messages (ticket_id, author_id, body) values (p_ticket, v_me, btrim(p_body)) returning id into v_id;
  update horsegpt.support_tickets t set status = 'open', closed_at = null,
    due_at = case when t.status = 'open' then t.due_at else horsegpt.add_business_days(now(), 2) end
  where t.id = p_ticket;
  return v_id;
end $function$;

CREATE OR REPLACE FUNCTION horsegpt.upload_reread(p_upload uuid, p_model text DEFAULT NULL::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_me uuid := (select auth.uid()); v_job uuid;
begin
  if not horsegpt.is_member() or not exists (select 1 from horsegpt.uploads u where u.id = p_upload
       and u.owner_id = v_me and u.status in ('needs_review', 'needs_retake', 'failed')) then
    raise exception 'HG_NOT_READY: this file cannot be read again now' using errcode = '22023';
  end if;
  if p_model is not null and (p_model !~ '^[A-Za-z0-9._:/-]{1,80}$' or p_model ~ '\.\.') then
    raise exception 'HG_BAD_MODEL: unknown model' using errcode = '22023';
  end if;
  if not horsegpt.is_admin() and (
       select count(*) from horsegpt.upload_log g join horsegpt.uploads u on u.id = g.upload_id
       where u.owner_id = v_me and g.step = 'reread' and g.at > now() - interval '1 day') >= horsegpt.setting_int('upload_rereads_per_day', 20) then
    raise exception 'HG_REREAD_LIMIT: % second reads a day; try again tomorrow', horsegpt.setting_int('upload_rereads_per_day', 20) using errcode = '54000';
  end if;
  insert into horsegpt.extraction_jobs (upload_id, owner_id, model) values (p_upload, v_me, p_model) returning id into v_job;
  update horsegpt.uploads set status = 'queued', retake_tip = null where id = p_upload;
  perform horsegpt.records_log(p_upload, v_job, 'reread', p_model, null, null);
  return v_job;
end $function$;

CREATE OR REPLACE FUNCTION horsegpt.upload_share_link(p_upload uuid, p_days integer DEFAULT 7, p_label text DEFAULT NULL::text)
 RETURNS TABLE(share_id uuid, token text, expires_at timestamp with time zone)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_me uuid := (select auth.uid()); v_token text; v_id uuid; v_exp timestamptz;
begin
  if not horsegpt.is_member() or not exists (select 1 from horsegpt.uploads u where u.id = p_upload and u.owner_id = v_me) then
    raise exception 'HG_NOT_OWNER: only the person who added the file can share it' using errcode = '42501';
  end if;
  if p_days is null or p_days not between 1 and 30 then
    raise exception 'HG_BAD_DAYS: a link lasts 1 to 30 days' using errcode = '22023';
  end if;
  if (select count(*) from horsegpt.upload_shares s where s.owner_id = v_me and s.token_hash is not null
        and s.created_at > now() - interval '1 day') >= horsegpt.setting_int('upload_links_per_day', 50) then
    raise exception 'HG_SHARE_LIMIT: % links a day; try again tomorrow', horsegpt.setting_int('upload_links_per_day', 50) using errcode = '54000';
  end if;
  v_token := translate(encode(extensions.gen_random_bytes(24), 'base64'), '+/=', '-_');
  v_exp := now() + make_interval(days => p_days);
  insert into horsegpt.upload_shares (upload_id, owner_id, token_hash, label, expires_at)
  values (p_upload, v_me, encode(extensions.digest(v_token, 'sha256'), 'hex'),
          nullif(left(btrim(coalesce(p_label, '')), 80), ''), v_exp)
  returning id into v_id;
  perform horsegpt.records_log(p_upload, null, 'shared_link', null, null, null);
  return query select v_id, v_token, v_exp;
end $function$;
