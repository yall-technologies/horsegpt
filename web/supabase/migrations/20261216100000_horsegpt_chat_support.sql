-- HorseGPT: chat, AI helpers, support and help (2026-12-16). Target: Supabase project "HorseGPT APP".
-- Touches only the horsegpt and horsegpt_lockbox schemas and adds one private storage bucket ("support").
-- Nothing here reads or changes fleet_ops, mail or public.
--
-- WHAT THIS ADDS, IN PLAIN WORDS
--   Chat (private, in the lockbox; reached only through functions):
--     * Projects that group chats, files and horses, with their own instructions, and can be shared with
--       other members as viewer or editor.
--     * Pin, archive, rename, move to project, temporary chats (never listed, searched, shared or remembered,
--       wiped after a day), search my chats, export all my chats, delete all my chats, edit-and-ask-again.
--     * One row per source behind an answer (with a "checked" mark for the citation check), "data as of",
--       ask-next questions, attached upload ids, which job/model answered, stopped/failed state.
--     * Memory notes the user can list, edit, delete, clear, or switch off; personal settings
--       (custom instructions, memory on/off, default job, sources, mode, language, voice, look).
--     * Side documents (sale ad, feed plan, letter, table/CSV) saved to a chat, project or own horse.
--     * Share links: a read-only copy of an answer or a chat that other signed-in members can open and
--       continue in their own chat; the owner can turn a link off.
--     * A question log so the daily limits keep counting after a chat is deleted.
--   AI settings (admins change them, no code release needed):
--     * ai_jobs: the model switcher ("Quick answer", "Deep answer", "Vet and health", "Pedigree", ...),
--       each with a backup model, a per-answer cost limit and the plan that unlocks it.
--     * plan_limits: daily questions per plan (Free = 3 a day). The plan a member is on is read from
--       horsegpt.accounts.plan_code, which the billing work sets (empty = no plan yet, no plan cap).
--     * prompts with versions; AI helpers per area code and their one-at-a-time questions.
--     * feature switches (memory, share links, image making off, Google Drive off, monthly AI cap, ...).
--     * ai_usage: every AI call with model, tokens and cost; monthly cap ("HorseGPT is busy") with the
--       free share stopping first, and an alert row for Kinnon when a cap is reached.
--     * answer cache for public questions (only the server key or an admin can write it).
--     * thumbs up/down; "report a wrong answer" (copies the question and answer only with the user's yes);
--       admins can turn a report into an answer-test question.
--     * research jobs and fact proposals (facts matching the registry or 2 sources are marked added).
--     * saved-search alerts; a horse-words glossary; data-as-of dates and trusted sources,
--       pattern/medication/first-aid/news source kinds on the knowledge tables.
--   Support and help:
--     * support tickets and their messages (member sees own; admins all; internal notes hidden),
--       reply due date (2 business days), Sentry error id, screenshot in the private "support" bucket.
--     * help articles (members read published ones; admins write) with search for the help helper.
--     * data requests (see, correct, hide name, export, delete) with a 30-day due date.
--   Housekeeping job (pg_cron, only if installed): hourly, wipes temporary chats older than a day and
--   question-log rows older than two days.
--
-- CHANGES TO EXISTING OBJECTS (called out):
--   horsegpt.accounts               + plan_code (only if the column does not exist yet)
--   horsegpt_lockbox.conversations  + project_id, pinned_at, archived_at, is_temporary
--   horsegpt_lockbox.messages       + job, status, followups, attachments, data_as_of, language, sources_used, tsv;
--                                     created_at default now() -> clock_timestamp() (keeps order inside one transaction)
--   horsegpt.knowledge_sources      + data_as_of, trusted, trust_rank, image_url; kind check widened
--   functions replaced: chat_list (new optional args, more columns), chat_messages (more columns, shared projects),
--     chat_new (optional project / temporary), chat_add_message (same args; shared projects, question log),
--     chat_quota (adds 'plan' and 'busy')
--
-- UNDO (run as the database owner, in this order):
--   do $$ begin if exists (select 1 from pg_extension where extname = 'pg_cron') then
--     perform cron.unschedule(jobid) from cron.job where jobname = 'horsegpt_chat_housekeeping'; end if; end $$;
--   drop policy if exists horsegpt_support_insert on storage.objects;
--   drop policy if exists horsegpt_support_select on storage.objects;
--   drop policy if exists horsegpt_support_delete on storage.objects;
--   delete from storage.objects where bucket_id = 'support'; delete from storage.buckets where id = 'support';
--   drop function if exists horsegpt.chat_list(boolean, uuid, int, timestamptz), horsegpt.chat_messages(uuid),
--     horsegpt.chat_new(text, uuid, boolean);
--   -- then re-run, unchanged, these bodies from the earlier files: chat_list(), chat_messages(uuid), chat_new(text)
--   -- and their grants from 20261215220000_horsegpt_wave1.sql; chat_add_message(...) and chat_quota() from
--   -- 20261216000000_horsegpt_review_fixes.sql.
--   drop function if exists
--     horsegpt.chat_housekeeping(), horsegpt.chat_update(uuid, text, boolean, boolean), horsegpt.chat_move(uuid, uuid),
--     horsegpt.chat_truncate(uuid), horsegpt.chat_search(text, int), horsegpt.chat_export_all(), horsegpt.chat_delete_all(),
--     horsegpt.chat_message_meta(uuid, jsonb), horsegpt.chat_set_citations(uuid, jsonb), horsegpt.chat_citations(uuid),
--     horsegpt.chat_citation_check(uuid, int, text), horsegpt.chat_limits(),
--     horsegpt.project_create(text, text), horsegpt.project_update(uuid, text, text, boolean), horsegpt.project_delete(uuid),
--     horsegpt.project_list(), horsegpt.project_share(uuid, bigint, text), horsegpt.project_unshare(uuid, bigint),
--     horsegpt.project_leave(uuid), horsegpt.project_members(uuid), horsegpt.project_add_item(uuid, text, uuid),
--     horsegpt.project_remove_item(uuid, text, uuid), horsegpt.project_items(uuid),
--     horsegpt.memory_list(), horsegpt.memory_context(), horsegpt.memory_add(text, uuid), horsegpt.memory_update(uuid, text),
--     horsegpt.memory_delete(uuid), horsegpt.memory_clear(), horsegpt.settings_get(), horsegpt.settings_set(jsonb),
--     horsegpt.doc_save(uuid, text, text, text, text, uuid, uuid, uuid), horsegpt.doc_list(uuid, uuid), horsegpt.doc_get(uuid),
--     horsegpt.doc_delete(uuid), horsegpt.share_create(uuid, uuid), horsegpt.share_list(), horsegpt.share_revoke(uuid),
--     horsegpt.share_view(text), horsegpt.share_continue(text),
--     horsegpt.answer_feedback_set(uuid, smallint, text, text), horsegpt.admin_answer_feedback_summary(int),
--     horsegpt.answer_report_create(uuid, text, boolean), horsegpt.admin_answer_reports(text),
--     horsegpt.admin_answer_report_resolve(uuid, text, text, text),
--     horsegpt.plan_of(uuid), horsegpt.ai_budget_state(), horsegpt.ai_job_picker(), horsegpt.ai_job_config(text),
--     horsegpt.ai_usage_log(text, text, text, int, int, numeric, text, int, uuid, uuid), horsegpt.admin_ai_usage(date, date),
--     horsegpt.prompt_get(text), horsegpt.prompt_publish(text, text, text), horsegpt.prompt_activate(text, int),
--     horsegpt.cache_get(text, text, text, text), horsegpt.cache_put(text, text, text, text, text, jsonb, interval),
--     horsegpt.research_request(text, text, text, uuid), horsegpt.research_job_set(uuid, text),
--     horsegpt.fact_propose(uuid, text, text, text, text, text, text, numeric, int, boolean), horsegpt.fact_review(uuid, text),
--     horsegpt.help_search(text, int), horsegpt.add_business_days(timestamptz, int),
--     horsegpt.support_ticket_create(text, text, text, text, text, text, uuid, boolean), horsegpt.support_ticket_reply(uuid, text),
--     horsegpt.support_ticket_close(uuid), horsegpt.support_ticket_mark_emailed(uuid), horsegpt.admin_support_tickets(text),
--     horsegpt.admin_support_reply(uuid, text, boolean, text, boolean),
--     horsegpt.data_request_create(text, text, boolean), horsegpt.admin_data_request_log(text, text, text),
--     horsegpt.admin_data_requests(text), horsegpt.admin_data_request_set(uuid, text, text),
--     horsegpt.guard_saved_alerts(), horsegpt.stamp_updated_by(),
--     horsegpt_lockbox.project_role(uuid), horsegpt_lockbox.conv_access(uuid);
--   drop table if exists horsegpt.support_messages, horsegpt.support_tickets, horsegpt.help_articles, horsegpt.data_requests,
--     horsegpt.answer_feedback, horsegpt.answer_reports, horsegpt.answer_cache, horsegpt.ai_usage, horsegpt.ai_alerts,
--     horsegpt.helper_questions, horsegpt.ai_helpers, horsegpt.prompts, horsegpt.ai_jobs, horsegpt.plan_limits,
--     horsegpt.feature_switches, horsegpt.saved_alerts, horsegpt.fact_proposals, horsegpt.research_jobs,
--     horsegpt.glossary_terms;
--   drop table if exists horsegpt_lockbox.message_citations, horsegpt_lockbox.shared_links, horsegpt_lockbox.chat_documents,
--     horsegpt_lockbox.memory_items, horsegpt_lockbox.user_settings, horsegpt_lockbox.question_log,
--     horsegpt_lockbox.project_items, horsegpt_lockbox.project_members cascade;
--   alter table horsegpt_lockbox.conversations drop column project_id, drop column pinned_at, drop column archived_at,
--     drop column is_temporary;
--   drop table if exists horsegpt_lockbox.projects;
--   alter table horsegpt_lockbox.messages drop column tsv, drop column job, drop column status, drop column followups,
--     drop column attachments, drop column data_as_of, drop column language, drop column sources_used,
--     alter column created_at set default now();
--   alter table horsegpt.knowledge_sources drop constraint knowledge_sources_kind_check,
--     drop column data_as_of, drop column trusted, drop column trust_rank, drop column image_url;
--   alter table horsegpt.knowledge_sources add constraint knowledge_sources_kind_check
--     check (kind in ('rulebook', 'results', 'other'));
--   alter table horsegpt.accounts drop column if exists plan_code;  -- only if billing does not use it by then

-- ===========================================================================
-- 0. small helpers
-- ===========================================================================
create or replace function horsegpt.stamp_updated_by()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  new.updated_by := (select auth.uid());
  return new;
end $$;

-- Adds n business days (Mon-Fri, UTC) to a time. Used for the support reply target.
create or replace function horsegpt.add_business_days(p_from timestamptz, p_days int)
returns timestamptz language plpgsql stable set search_path = '' as $$
declare v timestamptz := p_from; n int := 0;
begin
  while n < greatest(coalesce(p_days, 0), 0) loop
    v := v + interval '1 day';
    if extract(isodow from (v at time zone 'utc')) < 6 then n := n + 1; end if;
  end loop;
  return v;
end $$;

-- ===========================================================================
-- 1. PLANS: daily question limits stored as data.
--    The member's plan is read from horsegpt.accounts.plan_code (billing sets it; members cannot).
--    NULL plan_code = no plan assigned yet (beta): only the 10/min and 200/day safety caps apply.
-- ===========================================================================
alter table horsegpt.accounts add column if not exists plan_code text
  check (plan_code is null or plan_code ~ '^[a-z0-9_]{2,30}$');
comment on column horsegpt.accounts.plan_code is
  'Plan code (free, starter, plus, pro, max, business). Set by the billing work only (no member grant). NULL = no plan yet.';

create table horsegpt.plan_limits (
  plan_code text primary key check (plan_code ~ '^[a-z0-9_]{2,30}$'),
  label text not null check (char_length(btrim(label)) between 2 and 40),
  rank int not null unique,
  daily_questions int check (daily_questions is null or daily_questions > 0),
  notes text check (notes is null or char_length(notes) <= 500),
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id) on delete set null
);
create index plan_limits_updated_by_idx on horsegpt.plan_limits (updated_by);
create trigger plan_limits_stamp before update on horsegpt.plan_limits
  for each row execute function horsegpt.stamp_updated_by();
-- Free 3 a day is from the Master Plan; the other plans' numbers are not set yet (NULL = no plan cap).
insert into horsegpt.plan_limits (plan_code, label, rank, daily_questions) values
  ('free', 'Free', 0, 3), ('starter', 'Starter', 10, null), ('plus', 'Plus', 20, null),
  ('pro', 'Pro', 30, null), ('max', 'Max', 40, null), ('business', 'Business', 50, null);

create or replace function horsegpt.plan_of(p_user uuid)
returns text language sql stable security definer set search_path = '' as $$
  select a.plan_code from horsegpt.accounts a where a.user_id = p_user;
$$;

-- ===========================================================================
-- 2. FEATURE SWITCHES and AI SETTINGS (admins write)
-- ===========================================================================
create table horsegpt.feature_switches (
  key text primary key check (key ~ '^[a-z0-9_]{2,60}$'),
  enabled boolean not null default true,
  value jsonb,
  members_can_read boolean not null default true,
  note text check (note is null or char_length(note) <= 500),
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id) on delete set null
);
create index feature_switches_updated_by_idx on horsegpt.feature_switches (updated_by);
create trigger feature_switches_stamp before update on horsegpt.feature_switches
  for each row execute function horsegpt.stamp_updated_by();
insert into horsegpt.feature_switches (key, enabled, value, members_can_read, note) values
  ('memory', true, null, true, 'Memory notes (CHAT-30)'),
  ('temporary_chat', true, null, true, 'Temporary chat (CHAT-31)'),
  ('projects', true, null, true, 'Projects and shared projects (CHAT-16, CHAT-17)'),
  ('share_links', true, null, true, 'Share an answer or chat (CHAT-29)'),
  ('deep_answer', true, null, true, 'Deep answer mode (CHAT-24)'),
  ('voice', true, null, true, 'Mic, voice mode, read aloud (CHAT-21)'),
  ('camera', true, null, true, 'Camera mode (CHAT-19)'),
  ('video', true, null, true, 'Video questions (CHAT-20)'),
  ('morning_news', true, null, true, 'Optional morning news list (CHAT-48)'),
  ('image_making', false, null, true, 'CHAT-35: off until Kinnon picks a paid image model and a cap'),
  ('google_drive', false, null, true, 'CHAT-36: off until Google app review passes'),
  ('empty_chat_examples', true,
   '["Is Dash due for shots?", "Who won the 2025 NFR barrels?", "Read my registration papers"]'::jsonb, true,
   'Example chips on the empty chat (CHAT-42)'),
  ('ai_monthly_cap_usd', true, null, false, 'CHAT-57: monthly AI cap in US dollars; null = no cap set yet (needs Kinnon''s number)'),
  ('ai_free_share_pct', true, null, false, 'CHAT-57: percent of the monthly cap the free plan may use before it stops first');

-- ai_jobs: the model switcher. A job may only be switched on once its provider is confirmed not to train
-- on user chats (CHAT-68). model NULL = use the app's OLLAMA_MODEL setting.
create table horsegpt.ai_jobs (
  job text primary key check (job ~ '^[a-z0-9_]{2,30}$'),
  label text not null check (char_length(btrim(label)) between 2 and 40),
  description text check (description is null or char_length(description) <= 300),
  provider text not null check (provider in ('ollama', 'gemini', 'other')),
  model text check (model is null or char_length(model) <= 120),
  fallback_provider text check (fallback_provider is null or fallback_provider in ('ollama', 'gemini', 'other')),
  fallback_model text check (fallback_model is null or char_length(fallback_model) <= 120),
  max_cost_usd numeric(10, 4) check (max_cost_usd is null or max_cost_usd > 0),
  plan_required text references horsegpt.plan_limits (plan_code) on update cascade on delete set null,
  in_picker boolean not null default true,
  sort int not null default 100,
  enabled boolean not null default false,
  no_training_confirmed boolean not null default false,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id) on delete set null,
  constraint ai_jobs_training_rule check (not enabled or no_training_confirmed)
);
create index ai_jobs_plan_required_idx on horsegpt.ai_jobs (plan_required);
create index ai_jobs_updated_by_idx on horsegpt.ai_jobs (updated_by);
create trigger ai_jobs_stamp before update on horsegpt.ai_jobs
  for each row execute function horsegpt.stamp_updated_by();
insert into horsegpt.ai_jobs (job, label, description, provider, model, fallback_provider, fallback_model, in_picker, sort) values
  ('quick', 'Quick answer', 'Fast answers for everyday questions', 'ollama', null, 'gemini', 'google/gemini-2.5-flash-lite', true, 10),
  ('deep', 'Deep answer', 'Longer search that reads more sources', 'ollama', null, 'gemini', 'google/gemini-2.5-flash-lite', true, 20),
  ('vet', 'Vet and health', 'Health questions; your vet decides', 'ollama', null, 'gemini', 'google/gemini-2.5-flash-lite', true, 30),
  ('pedigree', 'Pedigree', 'Registry and pedigree questions', 'ollama', null, 'gemini', 'google/gemini-2.5-flash-lite', true, 40),
  ('vision', 'Photos and video', 'Reads photos and video frames', 'ollama', null, 'gemini', 'google/gemini-2.5-flash-lite', false, 50),
  ('upload', 'Read files', 'Reads attached files for the upload review', 'ollama', null, 'gemini', 'google/gemini-2.5-flash-lite', false, 60);

create table horsegpt.prompts (
  id bigint primary key generated always as identity,
  key text not null check (key ~ '^[a-z0-9_.]{2,80}$'),
  version int not null check (version >= 1),
  body text not null check (char_length(btrim(body)) between 1 and 50000),
  active boolean not null default false,
  notes text check (notes is null or char_length(notes) <= 500),
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (key, version)
);
create unique index prompts_one_active on horsegpt.prompts (key) where active;
create index prompts_created_by_idx on horsegpt.prompts (created_by);

create table horsegpt.ai_helpers (
  area_code text primary key check (area_code ~ '^[a-z0-9_]{2,40}$'),
  label text not null check (char_length(btrim(label)) between 2 and 60),
  intro text check (intro is null or char_length(intro) <= 500),
  prompt_key text check (prompt_key is null or prompt_key ~ '^[a-z0-9_.]{2,80}$'),
  job text not null default 'quick' references horsegpt.ai_jobs (job) on update cascade,
  enabled boolean not null default true,
  sort int not null default 100,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id) on delete set null
);
create index ai_helpers_job_idx on horsegpt.ai_helpers (job);
create index ai_helpers_updated_by_idx on horsegpt.ai_helpers (updated_by);
create trigger ai_helpers_stamp before update on horsegpt.ai_helpers
  for each row execute function horsegpt.stamp_updated_by();

create table horsegpt.helper_questions (
  id bigint primary key generated always as identity,
  area_code text not null references horsegpt.ai_helpers (area_code) on update cascade on delete cascade,
  qkey text not null check (qkey ~ '^[a-z0-9_]{2,60}$'),
  version int not null default 1 check (version >= 1),
  question text not null check (char_length(btrim(question)) between 2 and 300),
  answer_kind text not null default 'choice' check (answer_kind in ('choice', 'text', 'yes_no', 'date', 'number')),
  choices jsonb not null default '[]'::jsonb check (jsonb_typeof(choices) = 'array' and jsonb_array_length(choices) <= 8),
  sort int not null default 100,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (area_code, qkey, version)
);
create unique index helper_questions_one_active on horsegpt.helper_questions (area_code, qkey) where active;

-- Seed: the help helper (Support PRD section 6) and the general chat helper. The 21 barn areas are added by that work.
insert into horsegpt.ai_helpers (area_code, label, intro, prompt_key, job, sort) values
  ('chat', 'HorseGPT', 'Ask any horse or rodeo question.', 'chat.system', 'quick', 0),
  ('help', 'Help', 'Ask how to do anything in HorseGPT.', 'helper.help', 'quick', 5);
insert into horsegpt.helper_questions (area_code, qkey, question, answer_kind, choices, sort) values
  ('help', 'topic', 'Is this about your plan, your invite, your horses, or something else?', 'choice',
   '["My plan", "My invite", "My horses", "Something else"]', 10),
  ('help', 'open_screen', 'Want me to open the screen for you?', 'yes_no', '[]', 20),
  ('help', 'fixed', 'Did that fix it?', 'yes_no', '[]', 30),
  ('help', 'contact_person', 'Want a person to look at it? I''ll send them what you told me.', 'yes_no', '[]', 40);

-- ai_usage: one row per AI call (CHAT-59). Admins read; members log their own calls through ai_usage_log().
create table horsegpt.ai_usage (
  id bigint primary key generated always as identity,
  user_id uuid references auth.users (id) on delete set null,
  plan_code text,
  conversation_id uuid,   -- loose: horsegpt_lockbox.conversations(id)
  message_id uuid,        -- loose: horsegpt_lockbox.messages(id)
  job text check (job is null or char_length(job) <= 30),
  provider text check (provider is null or char_length(provider) <= 30),
  model text check (model is null or char_length(model) <= 120),
  input_tokens int not null default 0 check (input_tokens between 0 and 10000000),
  output_tokens int not null default 0 check (output_tokens between 0 and 10000000),
  cost_usd numeric(12, 6) not null default 0 check (cost_usd >= 0),
  outcome text not null default 'ok' check (outcome in ('ok', 'backup', 'failed', 'stopped')),
  ms int check (ms is null or ms >= 0),
  created_at timestamptz not null default now()
);
create index ai_usage_created_idx on horsegpt.ai_usage (created_at);
create index ai_usage_user_idx on horsegpt.ai_usage (user_id, created_at desc);

create table horsegpt.ai_alerts (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('cap_reached', 'free_share_reached')),
  period text not null check (period ~ '^[0-9]{4}-[0-9]{2}$'),
  message text not null check (char_length(message) <= 500),
  created_at timestamptz not null default now(),
  seen_at timestamptz,
  unique (kind, period)
);

-- answer cache for public questions (CHAT-56). Only the server key or an admin writes; members read through cache_get().
create table horsegpt.answer_cache (
  id uuid primary key default gen_random_uuid(),
  question_hash text not null check (question_hash ~ '^[0-9a-f]{64}$'),
  question text not null check (char_length(question) <= 2000),
  job text not null default 'quick' check (char_length(job) <= 30),
  language text not null default 'en' check (language ~ '^[a-z]{2}(-[A-Za-z]{2})?$'),
  data_version text not null default '' check (char_length(data_version) <= 60),
  answer text not null check (char_length(answer) <= 20000),
  citations jsonb not null default '[]'::jsonb,
  hits int not null default 0,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '7 days',
  unique (question_hash, job, language, data_version)
);
create index answer_cache_expires_idx on horsegpt.answer_cache (expires_at);

-- ===========================================================================
-- 3. LOCKBOX: projects, chat extras, memory, settings, documents, share links
-- ===========================================================================
create table horsegpt_lockbox.projects (
  id uuid primary key default gen_random_uuid(),
  link_id uuid not null references horsegpt_lockbox.links (link_id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 120),
  instructions text check (instructions is null or char_length(instructions) <= 4000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  archived_at timestamptz
);
create index lockbox_projects_link_idx on horsegpt_lockbox.projects (link_id, updated_at desc);
create trigger lockbox_projects_touch before update on horsegpt_lockbox.projects
  for each row execute function horsegpt.touch_updated_at();

create table horsegpt_lockbox.project_members (
  project_id uuid not null references horsegpt_lockbox.projects (id) on delete cascade,
  member_link uuid not null references horsegpt_lockbox.links (link_id) on delete cascade,
  role text not null default 'viewer' check (role in ('viewer', 'editor')),
  added_at timestamptz not null default now(),
  primary key (project_id, member_link)
);
create index lockbox_project_members_link_idx on horsegpt_lockbox.project_members (member_link);

create table horsegpt_lockbox.project_items (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references horsegpt_lockbox.projects (id) on delete cascade,
  kind text not null check (kind in ('file', 'horse')),
  ref_id uuid not null,   -- file: loose uuid of an upload (uploads work); horse: horsegpt.animals(id)
  added_by uuid references horsegpt_lockbox.links (link_id) on delete set null,
  added_at timestamptz not null default now(),
  unique (project_id, kind, ref_id)
);
create index lockbox_project_items_added_by_idx on horsegpt_lockbox.project_items (added_by);

alter table horsegpt_lockbox.conversations
  add column project_id uuid references horsegpt_lockbox.projects (id) on delete set null,
  add column pinned_at timestamptz,
  add column archived_at timestamptz,
  add column is_temporary boolean not null default false,
  add constraint conversations_temp_no_project check (not is_temporary or project_id is null);
create index lockbox_conversations_project_idx on horsegpt_lockbox.conversations (project_id, updated_at desc);
create index lockbox_conversations_temp_idx on horsegpt_lockbox.conversations (created_at) where is_temporary;

alter table horsegpt_lockbox.messages
  alter column created_at set default clock_timestamp(),
  add column job text check (job is null or char_length(job) <= 30),
  add column status text not null default 'done' check (status in ('done', 'stopped', 'failed', 'backup')),
  add column followups jsonb not null default '[]'::jsonb
    check (jsonb_typeof(followups) = 'array' and jsonb_array_length(followups) <= 5),
  add column attachments uuid[] not null default '{}' check (cardinality(attachments) <= 20),  -- loose: upload ids
  add column data_as_of date,
  add column language text check (language is null or language ~ '^[a-z]{2}(-[A-Za-z]{2})?$'),
  add column sources_used text[] not null default '{}'
    check (sources_used <@ array['web', 'registry', 'records', 'rulebooks', 'results', 'members', 'general']::text[]),
  add column tsv tsvector generated always as (to_tsvector('english', content)) stored;
create index lockbox_messages_tsv_idx on horsegpt_lockbox.messages using gin (tsv);

create table horsegpt_lockbox.message_citations (
  message_id uuid not null references horsegpt_lockbox.messages (id) on delete cascade,
  n int not null check (n between 1 and 200),
  title text check (title is null or char_length(title) <= 300),
  url text check (url is null or (url ~ '^https?://[^ ]+$' and char_length(url) <= 1000)),
  source_kind text not null default 'web'
    check (source_kind in ('web', 'registry', 'rulebook', 'results', 'member_page', 'my_records', 'knowledge', 'general')),
  quote text check (quote is null or char_length(quote) <= 1000),
  data_as_of date,
  check_status text not null default 'unchecked' check (check_status in ('unchecked', 'ok', 'not_found', 'removed')),
  checked_at timestamptz,
  primary key (message_id, n)
);

-- Every typed or spoken question, by member. Survives chat deletes so daily limits keep counting.
create table horsegpt_lockbox.question_log (
  id bigint primary key generated always as identity,
  link_id uuid not null references horsegpt_lockbox.links (link_id) on delete cascade,
  asked_at timestamptz not null default clock_timestamp()
);
create index lockbox_question_log_idx on horsegpt_lockbox.question_log (link_id, asked_at desc);
insert into horsegpt_lockbox.question_log (link_id, asked_at)
  select m.link_id, m.created_at from horsegpt_lockbox.messages m
  where m.role = 'user' and m.created_at > now() - interval '1 day';

create table horsegpt_lockbox.memory_items (
  id uuid primary key default gen_random_uuid(),
  link_id uuid not null references horsegpt_lockbox.links (link_id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 500),
  source_conversation uuid references horsegpt_lockbox.conversations (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index lockbox_memory_link_idx on horsegpt_lockbox.memory_items (link_id, created_at desc);
create index lockbox_memory_conv_idx on horsegpt_lockbox.memory_items (source_conversation);
create trigger lockbox_memory_touch before update on horsegpt_lockbox.memory_items
  for each row execute function horsegpt.touch_updated_at();

create table horsegpt_lockbox.user_settings (
  link_id uuid primary key references horsegpt_lockbox.links (link_id) on delete cascade,
  custom_instructions text check (custom_instructions is null or char_length(custom_instructions) <= 3000),
  memory_on boolean not null default true,
  default_job text not null default 'quick' check (default_job ~ '^[a-z0-9_]{2,30}$'),
  sources text[] not null default array['web', 'registry', 'records']::text[]
    check (sources <@ array['web', 'registry', 'records']::text[]),
  mode text not null default 'auto' check (mode in ('auto', 'horse', 'general')),
  language text check (language is null or language ~ '^[a-z]{2}(-[A-Za-z]{2})?$'),
  voice text check (voice is null or char_length(voice) <= 40),
  read_aloud boolean not null default false,
  look text not null default 'light' check (look in ('light', 'dark', 'system')),
  morning_news boolean not null default false,
  updated_at timestamptz not null default now()
);
create trigger lockbox_settings_touch before update on horsegpt_lockbox.user_settings
  for each row execute function horsegpt.touch_updated_at();

create table horsegpt_lockbox.chat_documents (
  id uuid primary key default gen_random_uuid(),
  link_id uuid not null references horsegpt_lockbox.links (link_id) on delete cascade,
  conversation_id uuid references horsegpt_lockbox.conversations (id) on delete set null,
  project_id uuid references horsegpt_lockbox.projects (id) on delete set null,
  animal_id uuid references horsegpt.animals (id) on delete set null,
  title text not null check (char_length(btrim(title)) between 1 and 200),
  kind text not null default 'other' check (kind in ('sale_ad', 'feed_plan', 'letter', 'entry_list', 'table', 'other')),
  format text not null default 'markdown' check (format in ('markdown', 'csv', 'json')),
  body text not null default '' check (char_length(body) <= 100000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index lockbox_docs_link_idx on horsegpt_lockbox.chat_documents (link_id, updated_at desc);
create index lockbox_docs_conv_idx on horsegpt_lockbox.chat_documents (conversation_id);
create index lockbox_docs_project_idx on horsegpt_lockbox.chat_documents (project_id);
create index lockbox_docs_animal_idx on horsegpt_lockbox.chat_documents (animal_id);
create trigger lockbox_docs_touch before update on horsegpt_lockbox.chat_documents
  for each row execute function horsegpt.touch_updated_at();

create table horsegpt_lockbox.shared_links (
  id uuid primary key default gen_random_uuid(),
  token text not null unique
    default translate(encode(extensions.gen_random_bytes(24), 'base64'), '+/=', '-_'),
  link_id uuid not null references horsegpt_lockbox.links (link_id) on delete cascade,
  conversation_id uuid references horsegpt_lockbox.conversations (id) on delete set null,
  message_id uuid,   -- the shared answer (copy lives in snapshot)
  kind text not null check (kind in ('answer', 'chat')),
  title text not null check (char_length(title) <= 120),
  snapshot jsonb not null check (jsonb_typeof(snapshot) = 'array'),
  views int not null default 0,
  created_at timestamptz not null default now(),
  revoked_at timestamptz
);
create index lockbox_shared_links_link_idx on horsegpt_lockbox.shared_links (link_id, created_at desc);
create index lockbox_shared_links_conv_idx on horsegpt_lockbox.shared_links (conversation_id);

alter table horsegpt_lockbox.projects enable row level security;
alter table horsegpt_lockbox.projects force row level security;
alter table horsegpt_lockbox.project_members enable row level security;
alter table horsegpt_lockbox.project_members force row level security;
alter table horsegpt_lockbox.project_items enable row level security;
alter table horsegpt_lockbox.project_items force row level security;
alter table horsegpt_lockbox.message_citations enable row level security;
alter table horsegpt_lockbox.message_citations force row level security;
alter table horsegpt_lockbox.question_log enable row level security;
alter table horsegpt_lockbox.question_log force row level security;
alter table horsegpt_lockbox.memory_items enable row level security;
alter table horsegpt_lockbox.memory_items force row level security;
alter table horsegpt_lockbox.user_settings enable row level security;
alter table horsegpt_lockbox.user_settings force row level security;
alter table horsegpt_lockbox.chat_documents enable row level security;
alter table horsegpt_lockbox.chat_documents force row level security;
alter table horsegpt_lockbox.shared_links enable row level security;
alter table horsegpt_lockbox.shared_links force row level security;
-- No policies and no grants in the lockbox: only the door functions get in.
revoke all on horsegpt_lockbox.projects, horsegpt_lockbox.project_members, horsegpt_lockbox.project_items,
  horsegpt_lockbox.message_citations, horsegpt_lockbox.question_log, horsegpt_lockbox.memory_items,
  horsegpt_lockbox.user_settings, horsegpt_lockbox.chat_documents, horsegpt_lockbox.shared_links
  from public, anon, authenticated;

-- Access helpers (internal; no grants)
create or replace function horsegpt_lockbox.project_role(p_project uuid)
returns text language sql stable security definer set search_path = '' as $$
  select case when p.link_id = horsegpt_lockbox.my_link() then 'owner'
              else (select pm.role from horsegpt_lockbox.project_members pm
                    where pm.project_id = p.id and pm.member_link = horsegpt_lockbox.my_link()) end
  from horsegpt_lockbox.projects p
  where p.id = p_project and horsegpt_lockbox.my_link() is not null;
$$;

-- 'owner' (my chat), 'editor' (a chat in a project I own or edit), 'viewer', or NULL (no access).
create or replace function horsegpt_lockbox.conv_access(p_conv uuid)
returns text language sql stable security definer set search_path = '' as $$
  select case
    when c.link_id = horsegpt_lockbox.my_link() then 'owner'
    when c.project_id is not null then
      case horsegpt_lockbox.project_role(c.project_id) when 'owner' then 'editor' when 'editor' then 'editor'
                                                       when 'viewer' then 'viewer' end
    end
  from horsegpt_lockbox.conversations c
  where c.id = p_conv and horsegpt_lockbox.my_link() is not null;
$$;

-- ===========================================================================
-- 4. CHAT FUNCTIONS (replacements keep the old call shapes working)
-- ===========================================================================
drop function if exists horsegpt.chat_list();
create or replace function horsegpt.chat_list(p_archived boolean default false, p_project uuid default null,
                                              p_limit int default 50, p_before timestamptz default null)
returns table (id uuid, title text, updated_at timestamptz, created_at timestamptz, pinned boolean, archived boolean,
               project_id uuid, mine boolean)
language sql stable security definer set search_path = '' as $$
  select c.id, c.title, c.updated_at, c.created_at, c.pinned_at is not null, c.archived_at is not null, c.project_id,
         c.link_id = horsegpt_lockbox.my_link()
  from horsegpt_lockbox.conversations c
  where horsegpt_lockbox.my_link() is not null and not c.is_temporary
    and case when p_project is null
             then c.link_id = horsegpt_lockbox.my_link() and (c.archived_at is not null) = coalesce(p_archived, false)
             else c.project_id = p_project and horsegpt_lockbox.project_role(p_project) is not null end
    and (p_before is null or c.updated_at < p_before)
  order by (c.pinned_at is not null) desc, c.updated_at desc
  limit greatest(1, least(coalesce(p_limit, 50), 200));
$$;

drop function if exists horsegpt.chat_messages(uuid);
create or replace function horsegpt.chat_messages(p_conversation uuid)
returns table (id uuid, role text, content text, citations jsonb, actions jsonb, created_at timestamptz,
               model text, job text, status text, followups jsonb, attachments uuid[], data_as_of date,
               language text, sources_used text[], author_name text)
language sql stable security definer set search_path = '' as $$
  select m.id, m.role, m.content, m.citations, m.actions, m.created_at, m.model, m.job, m.status, m.followups,
         m.attachments, m.data_as_of, m.language, m.sources_used,
         case when m.role = 'user' then
           (select a.first_name || ' ' || left(a.last_name, 1) || '.' from horsegpt_lockbox.links l
            join horsegpt.accounts a on a.user_id = l.user_id where l.link_id = m.link_id) end
  from horsegpt_lockbox.messages m
  where m.conversation_id = p_conversation and horsegpt_lockbox.conv_access(p_conversation) is not null
  order by m.created_at limit 500;
$$;

drop function if exists horsegpt.chat_new(text);
create or replace function horsegpt.chat_new(p_title text, p_project uuid default null, p_temporary boolean default false)
returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare v_link uuid := horsegpt_lockbox.my_link(); v_id uuid;
begin
  if v_link is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  if p_project is not null then
    if coalesce(p_temporary, false) then
      raise exception 'HG_TEMPORARY: a temporary chat cannot be in a project' using errcode = '22023';
    end if;
    if coalesce(horsegpt_lockbox.project_role(p_project), 'viewer') = 'viewer' then
      raise exception 'Project not found' using errcode = '42501';
    end if;
  end if;
  insert into horsegpt_lockbox.conversations (link_id, title, project_id, is_temporary)
  values (v_link, left(coalesce(nullif(btrim(p_title), ''), 'New chat'), 120), p_project, coalesce(p_temporary, false))
  returning id into v_id;
  return v_id;
end $$;

-- Limits: 10 a minute and 200 a day for everyone; then the plan's daily number; then the monthly AI cap.
-- Answers: ok | signed_out | minute | day | plan | busy
create or replace function horsegpt.ai_budget_state()
returns text language plpgsql stable security definer set search_path = '' as $$
declare v_cap numeric; v_pct numeric; v_total numeric; v_free numeric;
        v_month timestamptz := date_trunc('month', now() at time zone 'utc') at time zone 'utc';
begin
  select (f.value #>> '{}')::numeric into v_cap from horsegpt.feature_switches f
   where f.key = 'ai_monthly_cap_usd' and f.enabled and jsonb_typeof(f.value) = 'number';
  if v_cap is null then return 'ok'; end if;
  select (f.value #>> '{}')::numeric into v_pct from horsegpt.feature_switches f
   where f.key = 'ai_free_share_pct' and f.enabled and jsonb_typeof(f.value) = 'number';
  select coalesce(sum(u.cost_usd), 0), coalesce(sum(u.cost_usd) filter (where coalesce(u.plan_code, 'free') = 'free'), 0)
    into v_total, v_free from horsegpt.ai_usage u where u.created_at >= v_month;
  if v_total >= v_cap then return 'busy'; end if;
  if v_pct is not null and v_free >= v_cap * v_pct / 100 then return 'free_stopped'; end if;
  return 'ok';
end $$;

create or replace function horsegpt.chat_quota()
returns text language plpgsql stable security definer set search_path = '' as $$
declare v_link uuid := horsegpt_lockbox.my_link(); v_min int; v_day int; v_plan text; v_cap int; v_budget text;
begin
  if v_link is null then return 'signed_out'; end if;
  select count(*) filter (where q.asked_at > now() - interval '1 minute'), count(*)
    into v_min, v_day
    from horsegpt_lockbox.question_log q where q.link_id = v_link and q.asked_at > now() - interval '1 day';
  if v_min >= 10 then return 'minute'; end if;
  if v_day >= 200 then return 'day'; end if;
  v_plan := horsegpt.plan_of((select auth.uid()));
  if v_plan is not null then
    select pl.daily_questions into v_cap from horsegpt.plan_limits pl where pl.plan_code = v_plan;
    if v_cap is not null and v_day >= v_cap then return 'plan'; end if;
  end if;
  v_budget := horsegpt.ai_budget_state();
  if v_budget = 'busy' or (v_budget = 'free_stopped' and coalesce(v_plan, 'free') = 'free') then return 'busy'; end if;
  return 'ok';
end $$;

-- For the soft wall card (CHAT-58): what limit, how many used, when it resets.
create or replace function horsegpt.chat_limits()
returns table (state text, plan_code text, plan_label text, daily_limit int, used_today int, resets_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select horsegpt.chat_quota(), a.plan_code, pl.label, coalesce(pl.daily_questions, 200),
         (select count(*)::int from horsegpt_lockbox.question_log q
           where q.link_id = horsegpt_lockbox.my_link() and q.asked_at > now() - interval '1 day'),
         (select min(q.asked_at) + interval '1 day' from horsegpt_lockbox.question_log q
           where q.link_id = horsegpt_lockbox.my_link() and q.asked_at > now() - interval '1 day')
  from horsegpt.accounts a left join horsegpt.plan_limits pl on pl.plan_code = a.plan_code
  where a.user_id = (select auth.uid()) and horsegpt.is_member();
$$;

create or replace function horsegpt.chat_add_message(
  p_conversation uuid, p_role text, p_content text,
  p_citations jsonb default '[]'::jsonb, p_actions jsonb default '[]'::jsonb, p_model text default null)
returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare v_link uuid := horsegpt_lockbox.my_link(); v_id uuid; v_acc text;
begin
  if v_link is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  v_acc := horsegpt_lockbox.conv_access(p_conversation);
  if v_acc is null then raise exception 'Chat not found' using errcode = '42501'; end if;
  if v_acc = 'viewer' then raise exception 'HG_VIEW_ONLY: you can read this project but not add to it' using errcode = '42501'; end if;
  if p_role = 'user' then
    if horsegpt.chat_quota() <> 'ok' then
      raise exception 'HG_CHAT_LIMIT: too many questions; wait and try again' using errcode = '54000';
    end if;
    insert into horsegpt_lockbox.question_log (link_id) values (v_link);
  end if;
  insert into horsegpt_lockbox.messages (conversation_id, link_id, role, content, citations, actions, model)
  values (p_conversation, v_link, p_role, p_content, coalesce(p_citations, '[]'::jsonb),
          coalesce(p_actions, '[]'::jsonb), p_model)
  returning id into v_id;
  update horsegpt_lockbox.conversations set updated_at = now() where id = p_conversation;
  return v_id;
end $$;

-- Extra facts about a saved message: job, status, followups, attachments, data_as_of, language, sources_used.
create or replace function horsegpt.chat_message_meta(p_message uuid, p_meta jsonb)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare v_conv uuid;
begin
  select m.conversation_id into v_conv from horsegpt_lockbox.messages m where m.id = p_message;
  if v_conv is null or coalesce(horsegpt_lockbox.conv_access(v_conv), 'viewer') = 'viewer' then
    raise exception 'Message not found' using errcode = '42501';
  end if;
  update horsegpt_lockbox.messages m set
    job = case when p_meta ? 'job' then p_meta ->> 'job' else m.job end,
    status = coalesce(p_meta ->> 'status', m.status),
    followups = coalesce(p_meta -> 'followups', m.followups),
    attachments = case when p_meta ? 'attachments'
                       then array(select jsonb_array_elements_text(p_meta -> 'attachments'))::uuid[] else m.attachments end,
    data_as_of = case when p_meta ? 'data_as_of' then (p_meta ->> 'data_as_of')::date else m.data_as_of end,
    language = case when p_meta ? 'language' then p_meta ->> 'language' else m.language end,
    sources_used = case when p_meta ? 'sources_used'
                        then array(select jsonb_array_elements_text(p_meta -> 'sources_used')) else m.sources_used end
  where m.id = p_message;
end $$;

-- Rename, pin, archive (owner only).
create or replace function horsegpt.chat_update(p_conversation uuid, p_title text default null,
                                                p_pinned boolean default null, p_archived boolean default null)
returns void language plpgsql volatile security definer set search_path = '' as $$
begin
  update horsegpt_lockbox.conversations c set
    title = coalesce(left(nullif(btrim(p_title), ''), 120), c.title),
    pinned_at = case when p_pinned is null then c.pinned_at when p_pinned then coalesce(c.pinned_at, now()) end,
    archived_at = case when p_archived is null then c.archived_at when p_archived then coalesce(c.archived_at, now()) end
  where c.id = p_conversation and c.link_id = horsegpt_lockbox.my_link();
  if not found then raise exception 'Chat not found' using errcode = '42501'; end if;
end $$;

-- Put my chat in a project I own or edit (NULL takes it out).
create or replace function horsegpt.chat_move(p_conversation uuid, p_project uuid)
returns void language plpgsql volatile security definer set search_path = '' as $$
begin
  if p_project is not null and coalesce(horsegpt_lockbox.project_role(p_project), 'viewer') = 'viewer' then
    raise exception 'Project not found' using errcode = '42501';
  end if;
  update horsegpt_lockbox.conversations c set project_id = p_project
  where c.id = p_conversation and c.link_id = horsegpt_lockbox.my_link() and not c.is_temporary;
  if not found then raise exception 'Chat not found' using errcode = '42501'; end if;
end $$;

-- Edit my question and ask again / regenerate: removes this message and everything after it in the chat.
create or replace function horsegpt.chat_truncate(p_message uuid)
returns int language plpgsql volatile security definer set search_path = '' as $$
declare v_conv uuid; v_at timestamptz; v_n int;
begin
  select m.conversation_id, m.created_at into v_conv, v_at from horsegpt_lockbox.messages m where m.id = p_message;
  if v_conv is null or coalesce(horsegpt_lockbox.conv_access(v_conv), 'viewer') = 'viewer' then
    raise exception 'Message not found' using errcode = '42501';
  end if;
  delete from horsegpt_lockbox.messages m where m.conversation_id = v_conv and m.created_at >= v_at;
  get diagnostics v_n = row_count;
  return v_n;
end $$;

create or replace function horsegpt.chat_search(p_q text, p_limit int default 20)
returns table (conversation_id uuid, title text, message_id uuid, role text, snippet text, created_at timestamptz)
language sql stable security definer set search_path = '' as $$
  with q as (select websearch_to_tsquery('english', left(coalesce(p_q, ''), 300)) as tsq),
       me as (select horsegpt_lockbox.my_link() as l)
  select c.id, c.title, m.id, m.role,
         ts_headline('english', m.content, q.tsq, 'MaxWords=25, MinWords=8, ShortWord=2'), m.created_at
  from q, me, horsegpt_lockbox.messages m join horsegpt_lockbox.conversations c on c.id = m.conversation_id
  where me.l is not null and not c.is_temporary and m.tsv @@ q.tsq
    and (c.link_id = me.l or (c.project_id is not null and horsegpt_lockbox.project_role(c.project_id) is not null))
  order by ts_rank_cd(m.tsv, q.tsq) desc, m.created_at desc
  limit greatest(1, least(coalesce(p_limit, 20), 50));
$$;

-- Export all my chats, memory notes, settings and documents as one JSON file.
create or replace function horsegpt.chat_export_all()
returns jsonb language sql stable security definer set search_path = '' as $$
  select case when horsegpt_lockbox.my_link() is null then null else jsonb_build_object(
    'exported_at', now(),
    'chats', coalesce((select jsonb_agg(jsonb_build_object(
        'id', c.id, 'title', c.title, 'created_at', c.created_at, 'project_id', c.project_id,
        'messages', coalesce((select jsonb_agg(jsonb_build_object('role', m.role, 'content', m.content,
            'citations', m.citations, 'created_at', m.created_at) order by m.created_at)
          from horsegpt_lockbox.messages m where m.conversation_id = c.id), '[]'::jsonb)) order by c.created_at)
      from horsegpt_lockbox.conversations c
      where c.link_id = horsegpt_lockbox.my_link() and not c.is_temporary), '[]'::jsonb),
    'memory', coalesce((select jsonb_agg(jsonb_build_object('body', mi.body, 'created_at', mi.created_at) order by mi.created_at)
      from horsegpt_lockbox.memory_items mi where mi.link_id = horsegpt_lockbox.my_link()), '[]'::jsonb),
    'documents', coalesce((select jsonb_agg(jsonb_build_object('title', d.title, 'kind', d.kind, 'format', d.format,
        'body', d.body, 'updated_at', d.updated_at) order by d.created_at)
      from horsegpt_lockbox.chat_documents d where d.link_id = horsegpt_lockbox.my_link()), '[]'::jsonb),
    'settings', (select to_jsonb(s) - 'link_id' from horsegpt_lockbox.user_settings s
                 where s.link_id = horsegpt_lockbox.my_link())) end;
$$;

create or replace function horsegpt.chat_delete_all()
returns int language plpgsql volatile security definer set search_path = '' as $$
declare v_link uuid := horsegpt_lockbox.my_link(); v_n int;
begin
  if v_link is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  delete from horsegpt_lockbox.conversations c where c.link_id = v_link;
  get diagnostics v_n = row_count;
  return v_n;
end $$;

-- Sources behind an answer, one row each (CHAT-03, CHAT-07, CHAT-08). Replaces the answer's rows.
create or replace function horsegpt.chat_set_citations(p_message uuid, p_citations jsonb)
returns int language plpgsql volatile security definer set search_path = '' as $$
declare v_conv uuid; v_n int;
begin
  select m.conversation_id into v_conv from horsegpt_lockbox.messages m where m.id = p_message and m.role = 'assistant';
  if v_conv is null or coalesce(horsegpt_lockbox.conv_access(v_conv), 'viewer') = 'viewer' then
    raise exception 'Message not found' using errcode = '42501';
  end if;
  if jsonb_typeof(coalesce(p_citations, '[]'::jsonb)) <> 'array' or jsonb_array_length(coalesce(p_citations, '[]'::jsonb)) > 200 then
    raise exception 'HG_BAD_CITATIONS: send a list of up to 200 sources' using errcode = '22023';
  end if;
  delete from horsegpt_lockbox.message_citations c where c.message_id = p_message;
  insert into horsegpt_lockbox.message_citations (message_id, n, title, url, source_kind, quote, data_as_of)
  select p_message, (e ->> 'n')::int, left(e ->> 'title', 300), e ->> 'url', coalesce(e ->> 'source_kind', 'web'),
         left(e ->> 'quote', 1000), (e ->> 'data_as_of')::date
  from jsonb_array_elements(coalesce(p_citations, '[]'::jsonb)) e;
  get diagnostics v_n = row_count;
  update horsegpt_lockbox.messages m set citations = coalesce(p_citations, '[]'::jsonb) where m.id = p_message;
  return v_n;
end $$;

create or replace function horsegpt.chat_citations(p_message uuid)
returns table (n int, title text, url text, source_kind text, quote text, data_as_of date, check_status text, checked_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select c.n, c.title, c.url, c.source_kind, c.quote, c.data_as_of, c.check_status, c.checked_at
  from horsegpt_lockbox.message_citations c join horsegpt_lockbox.messages m on m.id = c.message_id
  where c.message_id = p_message and horsegpt_lockbox.conv_access(m.conversation_id) is not null
  order by c.n;
$$;

create or replace function horsegpt.chat_citation_check(p_message uuid, p_n int, p_status text)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare v_conv uuid;
begin
  select m.conversation_id into v_conv from horsegpt_lockbox.messages m where m.id = p_message;
  if v_conv is null or coalesce(horsegpt_lockbox.conv_access(v_conv), 'viewer') = 'viewer' then
    raise exception 'Message not found' using errcode = '42501';
  end if;
  update horsegpt_lockbox.message_citations c set check_status = p_status, checked_at = now()
  where c.message_id = p_message and c.n = p_n;
  if not found then raise exception 'HG_NOT_FOUND: no such source number' using errcode = '22023'; end if;
end $$;

-- ===========================================================================
-- 5. PROJECTS
-- ===========================================================================
create or replace function horsegpt.project_create(p_name text, p_instructions text default null)
returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare v_link uuid := horsegpt_lockbox.my_link(); v_id uuid;
begin
  if v_link is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  if (select count(*) from horsegpt_lockbox.projects p where p.link_id = v_link) >= 200 then
    raise exception 'HG_PROJECT_LIMIT: 200 projects at most' using errcode = '54000';
  end if;
  insert into horsegpt_lockbox.projects (link_id, name, instructions)
  values (v_link, btrim(p_name), nullif(btrim(coalesce(p_instructions, '')), ''))
  returning id into v_id;
  return v_id;
end $$;

create or replace function horsegpt.project_update(p_project uuid, p_name text default null,
                                                   p_instructions text default null, p_archived boolean default null)
returns void language plpgsql volatile security definer set search_path = '' as $$
begin
  update horsegpt_lockbox.projects p set
    name = coalesce(nullif(btrim(p_name), ''), p.name),
    instructions = case when p_instructions is null then p.instructions else nullif(btrim(p_instructions), '') end,
    archived_at = case when p_archived is null then p.archived_at when p_archived then coalesce(p.archived_at, now()) end
  where p.id = p_project and p.link_id = horsegpt_lockbox.my_link();
  if not found then raise exception 'Project not found' using errcode = '42501'; end if;
end $$;

create or replace function horsegpt.project_delete(p_project uuid)
returns void language plpgsql volatile security definer set search_path = '' as $$
begin
  delete from horsegpt_lockbox.projects p where p.id = p_project and p.link_id = horsegpt_lockbox.my_link();
  if not found then raise exception 'Project not found' using errcode = '42501'; end if;
end $$;

create or replace function horsegpt.project_list()
returns table (id uuid, name text, instructions text, role text, archived boolean, owner_name text,
               chat_count int, member_count int, updated_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select p.id, p.name, p.instructions, horsegpt_lockbox.project_role(p.id), p.archived_at is not null,
         (select a.first_name || ' ' || left(a.last_name, 1) || '.' from horsegpt_lockbox.links l
           join horsegpt.accounts a on a.user_id = l.user_id where l.link_id = p.link_id),
         (select count(*)::int from horsegpt_lockbox.conversations c where c.project_id = p.id),
         (select count(*)::int from horsegpt_lockbox.project_members pm where pm.project_id = p.id),
         p.updated_at
  from horsegpt_lockbox.projects p
  where horsegpt_lockbox.my_link() is not null
    and (p.link_id = horsegpt_lockbox.my_link()
         or exists (select 1 from horsegpt_lockbox.project_members pm
                    where pm.project_id = p.id and pm.member_link = horsegpt_lockbox.my_link()))
  order by p.updated_at desc limit 500;
$$;

-- Owner invites a member (by member number) as viewer or editor. Not across a block either way.
create or replace function horsegpt.project_share(p_project uuid, p_member_no bigint, p_role text default 'viewer')
returns void language plpgsql volatile security definer set search_path = '' as $$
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
  if (select count(*) from horsegpt_lockbox.project_members pm where pm.project_id = p_project) >= 25 then
    raise exception 'HG_MEMBER_LIMIT: 25 people per project' using errcode = '54000';
  end if;
  select l.link_id into v_their from horsegpt_lockbox.links l where l.user_id = v_user;
  insert into horsegpt_lockbox.project_members (project_id, member_link, role) values (p_project, v_their, p_role)
  on conflict (project_id, member_link) do update set role = excluded.role;
end $$;

-- Remove a member; their own chats leave the project with them.
create or replace function horsegpt.project_unshare(p_project uuid, p_member_no bigint)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare v_their uuid;
begin
  if not exists (select 1 from horsegpt_lockbox.projects p where p.id = p_project and p.link_id = horsegpt_lockbox.my_link()) then
    raise exception 'Project not found' using errcode = '42501';
  end if;
  select l.link_id into v_their from horsegpt.accounts a join horsegpt_lockbox.links l on l.user_id = a.user_id
  where a.member_no = p_member_no;
  delete from horsegpt_lockbox.project_members pm where pm.project_id = p_project and pm.member_link = v_their;
  update horsegpt_lockbox.conversations c set project_id = null where c.project_id = p_project and c.link_id = v_their;
end $$;

create or replace function horsegpt.project_leave(p_project uuid)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare v_link uuid := horsegpt_lockbox.my_link();
begin
  delete from horsegpt_lockbox.project_members pm where pm.project_id = p_project and pm.member_link = v_link;
  if not found then raise exception 'Project not found' using errcode = '42501'; end if;
  update horsegpt_lockbox.conversations c set project_id = null where c.project_id = p_project and c.link_id = v_link;
end $$;

create or replace function horsegpt.project_members(p_project uuid)
returns table (member_no bigint, display_name text, role text, added_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select a.member_no, a.first_name || ' ' || left(a.last_name, 1) || '.', 'owner', p.created_at
  from horsegpt_lockbox.projects p join horsegpt_lockbox.links l on l.link_id = p.link_id
  join horsegpt.accounts a on a.user_id = l.user_id
  where p.id = p_project and horsegpt_lockbox.project_role(p_project) is not null
  union all
  select a.member_no, a.first_name || ' ' || left(a.last_name, 1) || '.', pm.role, pm.added_at
  from horsegpt_lockbox.project_members pm join horsegpt_lockbox.links l on l.link_id = pm.member_link
  join horsegpt.accounts a on a.user_id = l.user_id
  where pm.project_id = p_project and horsegpt_lockbox.project_role(p_project) is not null;
$$;

-- Add a file (loose upload id) or a horse the adder can see.
create or replace function horsegpt.project_add_item(p_project uuid, p_kind text, p_ref uuid)
returns void language plpgsql volatile security definer set search_path = '' as $$
begin
  if coalesce(horsegpt_lockbox.project_role(p_project), 'viewer') = 'viewer' then
    raise exception 'Project not found' using errcode = '42501';
  end if;
  if p_kind not in ('file', 'horse') then raise exception 'HG_BAD_KIND: file or horse' using errcode = '22023'; end if;
  if p_kind = 'horse' and not exists (
      select 1 from horsegpt.animals an where an.id = p_ref
        and (an.owner_id = (select auth.uid())
             or (an.visibility = 'members' and an.hidden_at is null and not horsegpt.blocked_by_me(an.owner_id)))) then
    raise exception 'HG_NOT_FOUND: horse not found' using errcode = '22023';
  end if;
  insert into horsegpt_lockbox.project_items (project_id, kind, ref_id, added_by)
  values (p_project, p_kind, p_ref, horsegpt_lockbox.my_link())
  on conflict (project_id, kind, ref_id) do nothing;
end $$;

create or replace function horsegpt.project_remove_item(p_project uuid, p_kind text, p_ref uuid)
returns void language plpgsql volatile security definer set search_path = '' as $$
begin
  if coalesce(horsegpt_lockbox.project_role(p_project), 'viewer') = 'viewer' then
    raise exception 'Project not found' using errcode = '42501';
  end if;
  delete from horsegpt_lockbox.project_items i where i.project_id = p_project and i.kind = p_kind and i.ref_id = p_ref;
end $$;

create or replace function horsegpt.project_items(p_project uuid)
returns table (kind text, ref_id uuid, horse_name text, added_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select i.kind, i.ref_id, (select an.name from horsegpt.animals an where i.kind = 'horse' and an.id = i.ref_id), i.added_at
  from horsegpt_lockbox.project_items i
  where i.project_id = p_project and horsegpt_lockbox.project_role(p_project) is not null
  order by i.added_at desc limit 500;
$$;

-- ===========================================================================
-- 6. MEMORY and SETTINGS
-- ===========================================================================
create or replace function horsegpt.memory_list()
returns table (id uuid, body text, source_conversation uuid, created_at timestamptz, updated_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select m.id, m.body, m.source_conversation, m.created_at, m.updated_at from horsegpt_lockbox.memory_items m
  where m.link_id = horsegpt_lockbox.my_link() order by m.created_at desc limit 500;
$$;

-- What the AI may use: nothing when memory is switched off.
create or replace function horsegpt.memory_context()
returns table (body text)
language sql stable security definer set search_path = '' as $$
  select m.body from horsegpt_lockbox.memory_items m
  where m.link_id = horsegpt_lockbox.my_link()
    and coalesce((select s.memory_on from horsegpt_lockbox.user_settings s where s.link_id = m.link_id), true)
    and coalesce((select f.enabled from horsegpt.feature_switches f where f.key = 'memory'), true)
  order by m.created_at desc limit 200;
$$;

create or replace function horsegpt.memory_add(p_body text, p_source_conversation uuid default null)
returns uuid language plpgsql volatile security definer set search_path = '' as $$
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
  if (select count(*) from horsegpt_lockbox.memory_items m where m.link_id = v_link) >= 200 then
    raise exception 'HG_MEMORY_FULL: 200 notes at most; delete some first' using errcode = '54000';
  end if;
  insert into horsegpt_lockbox.memory_items (link_id, body, source_conversation)
  values (v_link, btrim(p_body), p_source_conversation) returning id into v_id;
  return v_id;
end $$;

create or replace function horsegpt.memory_update(p_id uuid, p_body text)
returns void language plpgsql volatile security definer set search_path = '' as $$
begin
  update horsegpt_lockbox.memory_items m set body = btrim(p_body)
  where m.id = p_id and m.link_id = horsegpt_lockbox.my_link();
  if not found then raise exception 'Note not found' using errcode = '42501'; end if;
end $$;

create or replace function horsegpt.memory_delete(p_id uuid)
returns void language plpgsql volatile security definer set search_path = '' as $$
begin
  delete from horsegpt_lockbox.memory_items m where m.id = p_id and m.link_id = horsegpt_lockbox.my_link();
  if not found then raise exception 'Note not found' using errcode = '42501'; end if;
end $$;

create or replace function horsegpt.memory_clear()
returns int language plpgsql volatile security definer set search_path = '' as $$
declare v_n int;
begin
  delete from horsegpt_lockbox.memory_items m where m.link_id = horsegpt_lockbox.my_link();
  get diagnostics v_n = row_count;
  return v_n;
end $$;

create or replace function horsegpt.settings_get()
returns table (custom_instructions text, memory_on boolean, default_job text, sources text[], mode text, language text,
               voice text, read_aloud boolean, look text, morning_news boolean)
language sql stable security definer set search_path = '' as $$
  select s.custom_instructions, coalesce(s.memory_on, true), coalesce(s.default_job, 'quick'),
         coalesce(s.sources, array['web', 'registry', 'records']::text[]), coalesce(s.mode, 'auto'), s.language,
         s.voice, coalesce(s.read_aloud, false), coalesce(s.look, 'light'), coalesce(s.morning_news, false)
  from (select horsegpt_lockbox.my_link() as l) me
  left join horsegpt_lockbox.user_settings s on s.link_id = me.l
  where me.l is not null;
$$;

-- Saves only the keys sent. Keys: custom_instructions, memory_on, default_job, sources, mode, language, voice,
-- read_aloud, look, morning_news.
create or replace function horsegpt.settings_set(p jsonb)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare v_link uuid := horsegpt_lockbox.my_link();
begin
  if v_link is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  if p is null or jsonb_typeof(p) <> 'object' then raise exception 'HG_BAD_SETTINGS' using errcode = '22023'; end if;
  insert into horsegpt_lockbox.user_settings (link_id) values (v_link) on conflict (link_id) do nothing;
  update horsegpt_lockbox.user_settings s set
    custom_instructions = case when p ? 'custom_instructions' then nullif(btrim(p ->> 'custom_instructions'), '') else s.custom_instructions end,
    memory_on = coalesce((p ->> 'memory_on')::boolean, s.memory_on),
    default_job = coalesce(p ->> 'default_job', s.default_job),
    sources = case when p ? 'sources' then array(select jsonb_array_elements_text(p -> 'sources')) else s.sources end,
    mode = coalesce(p ->> 'mode', s.mode),
    language = case when p ? 'language' then nullif(p ->> 'language', '') else s.language end,
    voice = case when p ? 'voice' then nullif(p ->> 'voice', '') else s.voice end,
    read_aloud = coalesce((p ->> 'read_aloud')::boolean, s.read_aloud),
    look = coalesce(p ->> 'look', s.look),
    morning_news = coalesce((p ->> 'morning_news')::boolean, s.morning_news)
  where s.link_id = v_link;
end $$;

-- ===========================================================================
-- 7. SIDE DOCUMENTS (CHAT-33, CHAT-34)
-- ===========================================================================
create or replace function horsegpt.doc_save(p_id uuid, p_title text, p_kind text default 'other', p_format text default 'markdown',
                                             p_body text default '', p_conversation uuid default null,
                                             p_project uuid default null, p_animal uuid default null)
returns uuid language plpgsql volatile security definer set search_path = '' as $$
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
    if (select count(*) from horsegpt_lockbox.chat_documents d where d.link_id = v_link) >= 1000 then
      raise exception 'HG_DOC_LIMIT: 1000 documents at most' using errcode = '54000';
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
end $$;

create or replace function horsegpt.doc_list(p_project uuid default null, p_conversation uuid default null)
returns table (id uuid, title text, kind text, format text, conversation_id uuid, project_id uuid, animal_id uuid,
               mine boolean, updated_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select d.id, d.title, d.kind, d.format, d.conversation_id, d.project_id, d.animal_id,
         d.link_id = horsegpt_lockbox.my_link(), d.updated_at
  from horsegpt_lockbox.chat_documents d
  where horsegpt_lockbox.my_link() is not null
    and (d.link_id = horsegpt_lockbox.my_link()
         or (d.project_id is not null and horsegpt_lockbox.project_role(d.project_id) is not null))
    and (p_project is null or d.project_id = p_project)
    and (p_conversation is null or d.conversation_id = p_conversation)
  order by d.updated_at desc limit 500;
$$;

create or replace function horsegpt.doc_get(p_id uuid)
returns table (id uuid, title text, kind text, format text, body text, conversation_id uuid, project_id uuid,
               animal_id uuid, updated_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select d.id, d.title, d.kind, d.format, d.body, d.conversation_id, d.project_id, d.animal_id, d.updated_at
  from horsegpt_lockbox.chat_documents d
  where d.id = p_id and horsegpt_lockbox.my_link() is not null
    and (d.link_id = horsegpt_lockbox.my_link()
         or (d.project_id is not null and horsegpt_lockbox.project_role(d.project_id) is not null));
$$;

create or replace function horsegpt.doc_delete(p_id uuid)
returns void language plpgsql volatile security definer set search_path = '' as $$
begin
  delete from horsegpt_lockbox.chat_documents d where d.id = p_id and d.link_id = horsegpt_lockbox.my_link();
  if not found then raise exception 'Document not found' using errcode = '42501'; end if;
end $$;

-- ===========================================================================
-- 8. SHARE LINKS (CHAT-29). Signed-in members only (Kinnon: anon gets nothing).
-- ===========================================================================
create or replace function horsegpt.share_create(p_conversation uuid, p_message uuid default null)
returns table (id uuid, token text)
language plpgsql volatile security definer set search_path = '' as $$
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
  if (select count(*) from horsegpt_lockbox.shared_links s where s.link_id = v_link and s.created_at > now() - interval '1 day') >= 50 then
    raise exception 'HG_SHARE_LIMIT: 50 share links a day' using errcode = '54000';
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
end $$;

create or replace function horsegpt.share_list()
returns table (id uuid, token text, kind text, title text, conversation_id uuid, views int, created_at timestamptz,
               revoked_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select s.id, s.token, s.kind, s.title, s.conversation_id, s.views, s.created_at, s.revoked_at
  from horsegpt_lockbox.shared_links s where s.link_id = horsegpt_lockbox.my_link()
  order by s.created_at desc limit 500;
$$;

create or replace function horsegpt.share_revoke(p_id uuid)
returns void language plpgsql volatile security definer set search_path = '' as $$
begin
  update horsegpt_lockbox.shared_links s set revoked_at = coalesce(s.revoked_at, now())
  where s.id = p_id and s.link_id = horsegpt_lockbox.my_link();
  if not found then raise exception 'Link not found' using errcode = '42501'; end if;
end $$;

-- status: ok | revoked | not_found. Never shows who shared it.
create or replace function horsegpt.share_view(p_token text)
returns table (status text, kind text, title text, snapshot jsonb, created_at timestamptz)
language plpgsql volatile security definer set search_path = '' as $$
#variable_conflict use_column
declare v horsegpt_lockbox.shared_links%rowtype;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  select * into v from horsegpt_lockbox.shared_links s where s.token = p_token;
  if not found then return query select 'not_found'::text, null::text, null::text, null::jsonb, null::timestamptz; return; end if;
  if v.revoked_at is not null then
    return query select 'revoked'::text, v.kind, null::text, null::jsonb, null::timestamptz; return;
  end if;
  update horsegpt_lockbox.shared_links s set views = least(s.views + 1, 1000000000) where s.id = v.id;
  return query select 'ok'::text, v.kind, v.title, v.snapshot, v.created_at;
end $$;

-- "Continue in HorseGPT": copies the shared messages into a new chat of my own.
create or replace function horsegpt.share_continue(p_token text)
returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare v_link uuid := horsegpt_lockbox.my_link(); v horsegpt_lockbox.shared_links%rowtype; v_conv uuid;
begin
  if v_link is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  select * into v from horsegpt_lockbox.shared_links s where s.token = p_token and s.revoked_at is null;
  if not found then raise exception 'HG_LINK_OFF: this link was turned off by its owner' using errcode = '22023'; end if;
  insert into horsegpt_lockbox.conversations (link_id, title) values (v_link, left(v.title, 120)) returning id into v_conv;
  insert into horsegpt_lockbox.messages (conversation_id, link_id, role, content, citations)
  select v_conv, v_link, e ->> 'role', e ->> 'content', coalesce(e -> 'citations', '[]'::jsonb)
  from jsonb_array_elements(v.snapshot) with ordinality as t(e, i) order by i;
  return v_conv;
end $$;

-- ===========================================================================
-- 9. FEEDBACK and WRONG-ANSWER REPORTS (CHAT-51, CHAT-52, SUP-14)
-- ===========================================================================
create table horsegpt.answer_feedback (
  id uuid primary key default gen_random_uuid(),
  message_id uuid not null references horsegpt_lockbox.messages (id) on delete cascade,
  giver uuid not null default auth.uid() references auth.users (id) on delete cascade,
  rating smallint not null check (rating in (-1, 1)),
  reason text check (reason is null or reason in ('wrong', 'no_source', 'outdated', 'unclear', 'unsafe', 'other')),
  note text check (note is null or char_length(note) <= 500),
  job text, model text,
  created_at timestamptz not null default now(),
  unique (message_id, giver)
);
create index answer_feedback_giver_idx on horsegpt.answer_feedback (giver);
create index answer_feedback_created_idx on horsegpt.answer_feedback (created_at desc);

create table horsegpt.answer_reports (
  id uuid primary key default gen_random_uuid(),
  reporter uuid references auth.users (id) on delete set null,
  message_id uuid,   -- loose on purpose: the copy below stays if the chat is deleted
  question text check (question is null or char_length(question) <= 20000),
  answer text not null check (char_length(answer) <= 20000),
  citations jsonb not null default '[]'::jsonb,
  model text, job text,
  note text check (note is null or char_length(note) <= 1000),
  consent_at timestamptz not null,
  status text not null default 'open' check (status in ('open', 'fixed', 'no_action', 'added_to_test')),
  admin_note text check (admin_note is null or char_length(admin_note) <= 1000),
  test_question_id bigint references horsegpt.answer_test_questions (id) on delete set null,
  created_at timestamptz not null default now(),
  resolved_at timestamptz,
  resolved_by uuid references auth.users (id) on delete set null
);
create index answer_reports_reporter_idx on horsegpt.answer_reports (reporter, created_at desc);
create index answer_reports_open_idx on horsegpt.answer_reports (created_at) where status = 'open';
create index answer_reports_resolved_by_idx on horsegpt.answer_reports (resolved_by);
create index answer_reports_test_q_idx on horsegpt.answer_reports (test_question_id);
create unique index answer_reports_one_open on horsegpt.answer_reports (reporter, message_id) where status = 'open';

-- p_rating: 1 up, -1 down, NULL removes my thumb.
create or replace function horsegpt.answer_feedback_set(p_message uuid, p_rating smallint, p_reason text default null,
                                                        p_note text default null)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare v_conv uuid; v_job text; v_model text;
begin
  select m.conversation_id, m.job, m.model into v_conv, v_job, v_model
  from horsegpt_lockbox.messages m where m.id = p_message and m.role = 'assistant';
  if v_conv is null or horsegpt_lockbox.conv_access(v_conv) is null then
    raise exception 'Message not found' using errcode = '42501';
  end if;
  if p_rating is null then
    delete from horsegpt.answer_feedback f where f.message_id = p_message and f.giver = (select auth.uid());
    return;
  end if;
  insert into horsegpt.answer_feedback (message_id, giver, rating, reason, note, job, model)
  values (p_message, (select auth.uid()), p_rating, p_reason, nullif(left(btrim(coalesce(p_note, '')), 500), ''), v_job, v_model)
  on conflict (message_id, giver) do update
    set rating = excluded.rating, reason = excluded.reason, note = excluded.note, created_at = now();
end $$;

create or replace function horsegpt.admin_answer_feedback_summary(p_days int default 30)
returns table (job text, model text, ups int, downs int)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not horsegpt.is_admin() then raise exception 'Only an admin can see feedback' using errcode = '42501'; end if;
  return query select f.job, f.model, count(*) filter (where f.rating = 1)::int, count(*) filter (where f.rating = -1)::int
  from horsegpt.answer_feedback f where f.created_at > now() - make_interval(days => greatest(1, least(coalesce(p_days, 30), 366)))
  group by f.job, f.model order by 4 desc;
end $$;

-- Copies the question and the answer to the review queue ONLY when p_consent is true.
create or replace function horsegpt.answer_report_create(p_message uuid, p_note text default null, p_consent boolean default false)
returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); m horsegpt_lockbox.messages%rowtype; v_q text; v_id uuid;
begin
  if not coalesce(p_consent, false) then
    raise exception 'HG_CONSENT: say yes to sending a copy of the question and answer first' using errcode = '22023';
  end if;
  select * into m from horsegpt_lockbox.messages x where x.id = p_message and x.role = 'assistant';
  if not found or horsegpt_lockbox.conv_access(m.conversation_id) is null then
    raise exception 'Message not found' using errcode = '42501';
  end if;
  if (select count(*) from horsegpt.answer_reports r where r.reporter = v_me and r.created_at > now() - interval '1 day') >= 10 then
    raise exception 'HG_REPORT_LIMIT: 10 reports a day; try again tomorrow' using errcode = '54000';
  end if;
  select x.content into v_q from horsegpt_lockbox.messages x
   where x.conversation_id = m.conversation_id and x.role = 'user' and x.created_at <= m.created_at
   order by x.created_at desc limit 1;
  insert into horsegpt.answer_reports (reporter, message_id, question, answer, citations, model, job, note, consent_at)
  values (v_me, p_message, v_q, m.content, m.citations, m.model, m.job, nullif(left(btrim(coalesce(p_note, '')), 1000), ''), now())
  on conflict (reporter, message_id) where status = 'open' do update set note = excluded.note
  returning id into v_id;
  return v_id;
end $$;

create or replace function horsegpt.admin_answer_reports(p_status text default 'open')
returns table (id uuid, question text, answer text, citations jsonb, model text, job text, note text, reporter_name text,
               status text, admin_note text, test_question_id bigint, created_at timestamptz, resolved_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not horsegpt.is_admin() then raise exception 'Only an admin can see answer reports' using errcode = '42501'; end if;
  return query
    select r.id, r.question, r.answer, r.citations, r.model, r.job, r.note,
           coalesce((select a.first_name || ' ' || a.last_name from horsegpt.accounts a where a.user_id = r.reporter), 'UNKNOWN'),
           r.status, r.admin_note, r.test_question_id, r.created_at, r.resolved_at
    from horsegpt.answer_reports r where r.status = coalesce(p_status, r.status)
    order by r.created_at desc limit 500;
end $$;

-- p_status: fixed | no_action | added_to_test (adds the question to the answer test set).
create or replace function horsegpt.admin_answer_report_resolve(p_id uuid, p_status text, p_note text default null,
                                                                p_topic text default 'reported')
returns void language plpgsql volatile security definer set search_path = '' as $$
declare r horsegpt.answer_reports%rowtype; v_q bigint;
begin
  if not horsegpt.is_admin() then raise exception 'Only an admin can act on answer reports' using errcode = '42501'; end if;
  if p_status not in ('fixed', 'no_action', 'added_to_test') then raise exception 'Unknown action' using errcode = '22023'; end if;
  select * into r from horsegpt.answer_reports x where x.id = p_id for update;
  if not found or r.status <> 'open' then raise exception 'HG_NOT_OPEN: this report is already closed' using errcode = '22023'; end if;
  if p_status = 'added_to_test' then
    if r.question is null or char_length(btrim(r.question)) < 5 then
      raise exception 'HG_NO_QUESTION: this report has no question to add' using errcode = '22023';
    end if;
    insert into horsegpt.answer_test_questions (question, topic, expects_source)
    values (left(btrim(r.question), 500), coalesce(p_topic, 'reported'), true)
    on conflict (question) do update set active = true
    returning id into v_q;
  end if;
  update horsegpt.answer_reports x set status = p_status, admin_note = nullif(left(btrim(coalesce(p_note, '')), 1000), ''),
    test_question_id = coalesce(v_q, x.test_question_id), resolved_at = now(), resolved_by = (select auth.uid())
  where x.id = p_id;
end $$;

-- ===========================================================================
-- 10. AI JOBS, USAGE, PROMPTS, CACHE functions
-- ===========================================================================
create or replace function horsegpt.ai_job_picker()
returns table (job text, label text, description text, locked boolean, plan_required text, plan_label text, sort int)
language sql stable security definer set search_path = '' as $$
  select j.job, j.label, j.description,
         coalesce(j.plan_required is not null and me.plan is not null
                  and coalesce((select pl.rank from horsegpt.plan_limits pl where pl.plan_code = me.plan), -1)
                      < (select pl.rank from horsegpt.plan_limits pl where pl.plan_code = j.plan_required), false),
         j.plan_required, (select pl.label from horsegpt.plan_limits pl where pl.plan_code = j.plan_required), j.sort
  from horsegpt.ai_jobs j, (select horsegpt.plan_of((select auth.uid())) as plan) me
  where j.enabled and j.in_picker and horsegpt.is_member()
  order by j.sort;
$$;

-- For the app server: the models to use for a job. A switched-off job falls back to 'quick'.
-- No row = use the app's built-in settings. A locked job raises HG_PLAN_LOCKED.
create or replace function horsegpt.ai_job_config(p_job text)
returns table (job text, provider text, model text, fallback_provider text, fallback_model text, max_cost_usd numeric)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
declare v_job text;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  select j.job into v_job from horsegpt.ai_jobs j where j.job = p_job and j.enabled;
  if v_job is null then v_job := 'quick'; end if;
  if exists (select 1 from horsegpt.ai_job_picker() p where p.job = v_job and p.locked) then
    raise exception 'HG_PLAN_LOCKED: this needs a bigger plan' using errcode = '42501';
  end if;
  return query select j.job, j.provider, j.model, j.fallback_provider, j.fallback_model, j.max_cost_usd
    from horsegpt.ai_jobs j where j.job = v_job and j.enabled;
end $$;

-- Logs one AI call for the signed-in member. Cost is capped at the job's per-answer limit; 120 calls a minute.
create or replace function horsegpt.ai_usage_log(p_job text, p_provider text, p_model text, p_input_tokens int,
                                                 p_output_tokens int, p_cost_usd numeric, p_outcome text default 'ok',
                                                 p_ms int default null, p_conversation uuid default null,
                                                 p_message uuid default null)
returns bigint language plpgsql volatile security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); v_id bigint; v_max numeric; v_state text; v_period text := to_char(now() at time zone 'utc', 'YYYY-MM');
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  if (select count(*) from horsegpt.ai_usage u where u.user_id = v_me and u.created_at > now() - interval '1 minute') >= 120 then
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
end $$;

create or replace function horsegpt.admin_ai_usage(p_from date default null, p_to date default null)
returns table (day date, job text, model text, calls int, input_tokens bigint, output_tokens bigint, cost_usd numeric, failures int)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not horsegpt.is_admin() then raise exception 'Only an admin can see AI usage' using errcode = '42501'; end if;
  return query
    select (u.created_at at time zone 'utc')::date, u.job, u.model, count(*)::int, sum(u.input_tokens)::bigint,
           sum(u.output_tokens)::bigint, sum(u.cost_usd), count(*) filter (where u.outcome = 'failed')::int
    from horsegpt.ai_usage u
    where u.created_at >= coalesce(p_from, (now() - interval '30 days')::date)
      and u.created_at < coalesce(p_to, (now() + interval '1 day')::date) + 1
    group by 1, 2, 3 order by 1 desc, 7 desc;
end $$;

create or replace function horsegpt.prompt_get(p_key text)
returns table (key text, version int, body text)
language sql stable security definer set search_path = '' as $$
  select p.key, p.version, p.body from horsegpt.prompts p where p.key = p_key and p.active and horsegpt.is_member();
$$;

-- Admin: saves a new version and makes it the one in use. Returns the version number.
create or replace function horsegpt.prompt_publish(p_key text, p_body text, p_notes text default null)
returns int language plpgsql volatile security definer set search_path = '' as $$
declare v int;
begin
  if not horsegpt.is_admin() then raise exception 'Only an admin can change prompts' using errcode = '42501'; end if;
  perform pg_advisory_xact_lock(hashtext('horsegpt.prompts:' || p_key));
  select coalesce(max(p.version), 0) + 1 into v from horsegpt.prompts p where p.key = p_key;
  update horsegpt.prompts p set active = false where p.key = p_key and p.active;
  insert into horsegpt.prompts (key, version, body, active, notes, created_by)
  values (p_key, v, p_body, true, nullif(left(btrim(coalesce(p_notes, '')), 500), ''), (select auth.uid()));
  return v;
end $$;

-- Admin: go back to an earlier version.
create or replace function horsegpt.prompt_activate(p_key text, p_version int)
returns void language plpgsql volatile security definer set search_path = '' as $$
begin
  if not horsegpt.is_admin() then raise exception 'Only an admin can change prompts' using errcode = '42501'; end if;
  if not exists (select 1 from horsegpt.prompts p where p.key = p_key and p.version = p_version) then
    raise exception 'HG_NOT_FOUND: no such prompt version' using errcode = '22023';
  end if;
  update horsegpt.prompts p set active = false where p.key = p_key and p.active;
  update horsegpt.prompts p set active = true where p.key = p_key and p.version = p_version;
end $$;

-- Same question text after lower-casing and squeezing spaces/punctuation = same cache entry.
create or replace function horsegpt.cache_get(p_question text, p_job text default 'quick', p_language text default 'en',
                                              p_data_version text default '')
returns table (answer text, citations jsonb, created_at timestamptz)
language plpgsql volatile security definer set search_path = '' as $$
#variable_conflict use_column
declare v_hash text := encode(extensions.digest(btrim(regexp_replace(lower(coalesce(p_question, '')), '[^[:alnum:]]+', ' ', 'g')), 'sha256'), 'hex');
        v_id uuid;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  update horsegpt.answer_cache c set hits = least(c.hits + 1, 2000000000)
   where c.question_hash = v_hash and c.job = coalesce(p_job, 'quick') and c.language = coalesce(p_language, 'en')
     and c.data_version = coalesce(p_data_version, '') and c.expires_at > now()
  returning c.id into v_id;
  return query select c.answer, c.citations, c.created_at from horsegpt.answer_cache c where c.id = v_id;
end $$;

-- Server key or admin only (members could otherwise plant answers others would see).
create or replace function horsegpt.cache_put(p_question text, p_job text, p_language text, p_data_version text,
                                              p_answer text, p_citations jsonb, p_ttl interval default interval '7 days')
returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare v_hash text := encode(extensions.digest(btrim(regexp_replace(lower(coalesce(p_question, '')), '[^[:alnum:]]+', ' ', 'g')), 'sha256'), 'hex');
        v_id uuid;
begin
  if (select auth.uid()) is not null and not horsegpt.is_admin() then
    raise exception 'Only the server or an admin can save cached answers' using errcode = '42501';
  end if;
  insert into horsegpt.answer_cache (question_hash, question, job, language, data_version, answer, citations, expires_at)
  values (v_hash, left(p_question, 2000), coalesce(p_job, 'quick'), coalesce(p_language, 'en'), coalesce(p_data_version, ''),
          p_answer, coalesce(p_citations, '[]'::jsonb), now() + least(coalesce(p_ttl, interval '7 days'), interval '90 days'))
  on conflict (question_hash, job, language, data_version) do update
    set answer = excluded.answer, citations = excluded.citations, created_at = now(), expires_at = excluded.expires_at
  returning id into v_id;
  return v_id;
end $$;

-- ===========================================================================
-- 11. RESEARCH JOBS and FACT PROPOSALS (CHAT-61)
-- ===========================================================================
create table horsegpt.research_jobs (
  id uuid primary key default gen_random_uuid(),
  asked_by uuid references auth.users (id) on delete set null,
  conversation_id uuid,   -- loose: horsegpt_lockbox.conversations(id)
  subject_kind text not null check (subject_kind in ('horse', 'event', 'result', 'person', 'rule', 'other')),
  subject_ref text check (subject_ref is null or char_length(subject_ref) <= 120),
  question text not null check (char_length(btrim(question)) between 3 and 500),
  status text not null default 'queued' check (status in ('queued', 'running', 'done', 'failed')),
  created_at timestamptz not null default now(),
  finished_at timestamptz
);
create index research_jobs_asked_by_idx on horsegpt.research_jobs (asked_by, created_at desc);
create index research_jobs_queued_idx on horsegpt.research_jobs (created_at) where status in ('queued', 'running');

create table horsegpt.fact_proposals (
  id uuid primary key default gen_random_uuid(),
  job_id uuid references horsegpt.research_jobs (id) on delete cascade,
  subject_kind text not null check (subject_kind in ('horse', 'event', 'result', 'person', 'rule', 'other')),
  subject_ref text check (subject_ref is null or char_length(subject_ref) <= 120),
  field text not null check (field ~ '^[a-z0-9_]{1,60}$'),
  value text not null check (char_length(value) between 1 and 1000),
  source_url text check (source_url is null or (source_url ~ '^https?://[^ ]+$' and char_length(source_url) <= 1000)),
  quote text check (quote is null or char_length(quote) <= 1000),
  confidence numeric(4, 3) check (confidence is null or confidence between 0 and 1),
  sources_count int not null default 1 check (sources_count >= 0),
  registry_match boolean not null default false,
  status text not null check (status in ('added', 'review', 'rejected')),
  reviewed_by uuid references auth.users (id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);
create index fact_proposals_job_idx on horsegpt.fact_proposals (job_id);
create index fact_proposals_review_idx on horsegpt.fact_proposals (created_at) where status = 'review';
create index fact_proposals_reviewed_by_idx on horsegpt.fact_proposals (reviewed_by);

create or replace function horsegpt.research_request(p_subject_kind text, p_subject_ref text, p_question text,
                                                     p_conversation uuid default null)
returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); v_id uuid;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  if not horsegpt.is_admin() and (select count(*) from horsegpt.research_jobs r
       where r.asked_by = v_me and r.created_at > now() - interval '1 day') >= 20 then
    raise exception 'HG_RESEARCH_LIMIT: 20 research requests a day' using errcode = '54000';
  end if;
  insert into horsegpt.research_jobs (asked_by, conversation_id, subject_kind, subject_ref, question)
  values (v_me, p_conversation, p_subject_kind, nullif(btrim(coalesce(p_subject_ref, '')), ''), btrim(p_question))
  returning id into v_id;
  return v_id;
end $$;

-- Server key or admin: move a job along.
create or replace function horsegpt.research_job_set(p_job uuid, p_status text)
returns void language plpgsql volatile security definer set search_path = '' as $$
begin
  if (select auth.uid()) is not null and not horsegpt.is_admin() then
    raise exception 'Only the research agent or an admin can update research jobs' using errcode = '42501';
  end if;
  update horsegpt.research_jobs r set status = p_status,
    finished_at = case when p_status in ('done', 'failed') then now() else null end
  where r.id = p_job;
  if not found then raise exception 'HG_NOT_FOUND: no such job' using errcode = '22023'; end if;
end $$;

-- Server key or admin: record a found fact. Registry match or 2+ sources = added; else review queue.
create or replace function horsegpt.fact_propose(p_job uuid, p_subject_kind text, p_subject_ref text, p_field text, p_value text,
                                                 p_source_url text, p_quote text, p_confidence numeric, p_sources_count int,
                                                 p_registry_match boolean default false)
returns table (id uuid, status text)
language plpgsql volatile security definer set search_path = '' as $$
#variable_conflict use_column
declare v_id uuid;
begin
  if (select auth.uid()) is not null and not horsegpt.is_admin() then
    raise exception 'Only the research agent or an admin can propose facts' using errcode = '42501';
  end if;
  insert into horsegpt.fact_proposals (job_id, subject_kind, subject_ref, field, value, source_url, quote, confidence,
                                       sources_count, registry_match, status)
  values (p_job, p_subject_kind, p_subject_ref, p_field, p_value, p_source_url, p_quote, p_confidence,
          coalesce(p_sources_count, 1), coalesce(p_registry_match, false),
          case when coalesce(p_registry_match, false) or coalesce(p_sources_count, 1) >= 2 then 'added' else 'review' end)
  returning fact_proposals.id into v_id;
  return query select f.id, f.status from horsegpt.fact_proposals f where f.id = v_id;
end $$;

create or replace function horsegpt.fact_review(p_id uuid, p_decision text)
returns void language plpgsql volatile security definer set search_path = '' as $$
begin
  if not horsegpt.is_admin() then raise exception 'Only an admin can review facts' using errcode = '42501'; end if;
  if p_decision not in ('added', 'rejected') then raise exception 'Unknown decision' using errcode = '22023'; end if;
  update horsegpt.fact_proposals f set status = p_decision, reviewed_by = (select auth.uid()), reviewed_at = now()
  where f.id = p_id and f.status = 'review';
  if not found then raise exception 'HG_NOT_OPEN: nothing to review' using errcode = '22023'; end if;
end $$;

-- ===========================================================================
-- 12. SAVED-SEARCH ALERTS (CHAT-38), GLOSSARY (CHAT-47), KNOWLEDGE extras (CHAT-07/44/45/46/48/49)
-- ===========================================================================
create table horsegpt.saved_alerts (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  query text not null check (char_length(btrim(query)) between 2 and 300),
  target_kind text not null default 'search' check (target_kind in ('horse', 'event', 'results', 'sale', 'search')),
  target_ref text check (target_ref is null or char_length(target_ref) <= 120),
  channel text not null default 'app' check (channel in ('app', 'email', 'both')),
  paused boolean not null default false,
  last_checked_at timestamptz,
  last_hit_at timestamptz,
  created_at timestamptz not null default now()
);
create index saved_alerts_owner_idx on horsegpt.saved_alerts (owner_id, created_at desc);
create index saved_alerts_check_idx on horsegpt.saved_alerts (last_checked_at nulls first) where not paused;

create or replace function horsegpt.guard_saved_alerts()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from horsegpt.saved_alerts s where s.owner_id = new.owner_id) >= 50 then
    raise exception 'HG_ALERT_LIMIT: 50 alerts at most' using errcode = '54000';
  end if;
  return new;
end $$;
create trigger saved_alerts_guard before insert on horsegpt.saved_alerts
  for each row execute function horsegpt.guard_saved_alerts();

create table horsegpt.glossary_terms (
  id uuid primary key default gen_random_uuid(),
  term text not null check (char_length(btrim(term)) between 1 and 80),
  meaning text not null check (char_length(btrim(meaning)) between 2 and 300),
  source_url text check (source_url is null or (source_url ~ '^https?://[^ ]+$' and char_length(source_url) <= 500)),
  language text not null default 'en' check (language ~ '^[a-z]{2}$'),
  created_at timestamptz not null default now()
);
create unique index glossary_terms_term_idx on horsegpt.glossary_terms (lower(term), language);

alter table horsegpt.knowledge_sources drop constraint knowledge_sources_kind_check;
alter table horsegpt.knowledge_sources
  add constraint knowledge_sources_kind_check
    check (kind in ('rulebook', 'results', 'other', 'pattern', 'medication', 'first_aid', 'news', 'trusted_site')),
  add column data_as_of date,
  add column trusted boolean not null default false,
  add column trust_rank int,
  add column image_url text check (image_url is null or (image_url ~ '^https://[^ ]+$' and char_length(image_url) <= 500));
-- Rulebook editions in force by date (CHAT-09) use the columns the horses/results work adds
-- (organization, edition, in_force_from, in_force_to); not repeated here.

-- ===========================================================================
-- 13. SUPPORT and HELP
-- ===========================================================================
create table horsegpt.help_articles (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) between 2 and 80),
  title text not null check (char_length(btrim(title)) between 2 and 160),
  body text not null check (char_length(btrim(body)) between 1 and 20000),
  area text not null default 'general' check (area ~ '^[a-z0-9_]{2,40}$'),
  screen_path text check (screen_path is null or (screen_path ~ '^/[^ ]*$' and char_length(screen_path) <= 200)),
  sort int not null default 100,
  published boolean not null default false,
  tsv tsvector generated always as (to_tsvector('english', title || ' ' || body)) stored,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id) on delete set null
);
create index help_articles_tsv_idx on horsegpt.help_articles using gin (tsv);
create index help_articles_area_idx on horsegpt.help_articles (area, sort);
create index help_articles_updated_by_idx on horsegpt.help_articles (updated_by);
create trigger help_articles_stamp before update on horsegpt.help_articles
  for each row execute function horsegpt.stamp_updated_by();

create or replace function horsegpt.help_search(p_q text, p_limit int default 5)
returns table (id uuid, slug text, title text, area text, screen_path text, snippet text, rank real)
language sql stable security definer set search_path = '' as $$
  with q as (select websearch_to_tsquery('english', left(coalesce(p_q, ''), 300)) as tsq)
  select h.id, h.slug, h.title, h.area, h.screen_path,
         ts_headline('english', h.body, q.tsq, 'MaxWords=35, MinWords=10'), ts_rank_cd(h.tsv, q.tsq)
  from q, horsegpt.help_articles h
  where horsegpt.is_member() and h.published and h.tsv @@ q.tsq
  order by 7 desc, h.sort limit greatest(1, least(coalesce(p_limit, 5), 20));
$$;

create table horsegpt.support_tickets (
  id uuid primary key default gen_random_uuid(),
  ticket_no bigint generated always as identity unique,
  user_id uuid references auth.users (id) on delete cascade,
  topic text not null check (topic in ('plan', 'invite', 'horses', 'uploads', 'account', 'data', 'problem', 'safety', 'child_account', 'other')),
  subject text not null check (char_length(btrim(subject)) between 2 and 160),
  status text not null default 'open' check (status in ('open', 'waiting', 'closed')),
  via text not null default 'app' check (via in ('app', 'chat', 'email', 'admin')),
  error_id text check (error_id is null or char_length(error_id) <= 120),          -- Sentry error id (SUP-16)
  page_url text check (page_url is null or char_length(page_url) <= 500),
  screenshot_path text check (screenshot_path is null or char_length(screenshot_path) <= 200),
  conversation_id uuid,   -- loose: horsegpt_lockbox.conversations(id), when the help helper handed over
  about_child boolean not null default false,
  due_at timestamptz,
  emailed_at timestamptz,
  first_reply_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  closed_at timestamptz,
  constraint support_tickets_screenshot_own check (screenshot_path is null or screenshot_path like user_id::text || '/%')
);
create index support_tickets_user_idx on horsegpt.support_tickets (user_id, created_at desc);
create index support_tickets_open_idx on horsegpt.support_tickets (due_at) where status <> 'closed';
create trigger support_tickets_touch before update on horsegpt.support_tickets
  for each row execute function horsegpt.touch_updated_at();

create table horsegpt.support_messages (
  id uuid primary key default gen_random_uuid(),
  ticket_id uuid not null references horsegpt.support_tickets (id) on delete cascade,
  author_id uuid references auth.users (id) on delete set null,
  from_support boolean not null default false,
  internal boolean not null default false,
  ai_drafted boolean not null default false,
  body text not null check (char_length(btrim(body)) between 1 and 8000),
  created_at timestamptz not null default clock_timestamp(),
  constraint support_messages_internal_staff check (not internal or from_support)
);
create index support_messages_ticket_idx on horsegpt.support_messages (ticket_id, created_at);
create index support_messages_author_idx on horsegpt.support_messages (author_id);

create table horsegpt.data_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users (id) on delete set null,
  requester_email text check (requester_email is null or (requester_email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' and char_length(requester_email) <= 254)),
  kind text not null check (kind in ('see', 'correct', 'hide_name', 'export', 'delete')),
  details text check (details is null or char_length(details) <= 2000),
  hide_name_on_results boolean,
  status text not null default 'open' check (status in ('open', 'in_progress', 'done', 'refused')),
  due_at timestamptz not null default now() + interval '30 days',
  created_at timestamptz not null default now(),
  done_at timestamptz,
  handled_by uuid references auth.users (id) on delete set null,
  admin_note text check (admin_note is null or char_length(admin_note) <= 1000),
  constraint data_requests_who check (user_id is not null or requester_email is not null),
  constraint data_requests_delete_answer check (kind <> 'delete' or user_id is null or hide_name_on_results is not null)
);
create index data_requests_user_idx on horsegpt.data_requests (user_id, created_at desc);
create index data_requests_open_idx on horsegpt.data_requests (due_at) where status in ('open', 'in_progress');
create index data_requests_handled_by_idx on horsegpt.data_requests (handled_by);
create unique index data_requests_one_open on horsegpt.data_requests (user_id, kind) where status in ('open', 'in_progress');

create or replace function horsegpt.support_ticket_create(p_topic text, p_subject text, p_body text, p_error_id text default null,
                                                          p_page_url text default null, p_screenshot_path text default null,
                                                          p_conversation uuid default null, p_about_child boolean default false)
returns table (id uuid, ticket_no bigint, due_at timestamptz)
language plpgsql volatile security definer set search_path = '' as $$
#variable_conflict use_column
declare v_me uuid := (select auth.uid()); v_id uuid;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  if (select count(*) from horsegpt.support_tickets t where t.user_id = v_me and t.created_at > now() - interval '1 day') >= 10 then
    raise exception 'HG_TICKET_LIMIT: 10 messages to support a day; email support@horsegpt.com' using errcode = '54000';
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
end $$;

create or replace function horsegpt.support_ticket_reply(p_ticket uuid, p_body text)
returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); v_id uuid;
begin
  if not horsegpt.is_member() or not exists (select 1 from horsegpt.support_tickets t where t.id = p_ticket and t.user_id = v_me) then
    raise exception 'Ticket not found' using errcode = '42501';
  end if;
  if (select count(*) from horsegpt.support_messages m join horsegpt.support_tickets t on t.id = m.ticket_id
       where t.user_id = v_me and m.author_id = v_me and m.created_at > now() - interval '1 day') >= 50 then
    raise exception 'HG_TICKET_LIMIT: too many messages today' using errcode = '54000';
  end if;
  insert into horsegpt.support_messages (ticket_id, author_id, body) values (p_ticket, v_me, btrim(p_body)) returning id into v_id;
  update horsegpt.support_tickets t set status = 'open', closed_at = null,
    due_at = case when t.status = 'open' then t.due_at else horsegpt.add_business_days(now(), 2) end
  where t.id = p_ticket;
  return v_id;
end $$;

create or replace function horsegpt.support_ticket_close(p_ticket uuid)
returns void language plpgsql volatile security definer set search_path = '' as $$
begin
  update horsegpt.support_tickets t set status = 'closed', closed_at = now()
  where t.id = p_ticket and (t.user_id = (select auth.uid()) or horsegpt.is_admin()) and horsegpt.is_member();
  if not found then raise exception 'Ticket not found' using errcode = '42501'; end if;
end $$;

-- After the app has emailed the copy to support@horsegpt.com.
create or replace function horsegpt.support_ticket_mark_emailed(p_ticket uuid)
returns void language plpgsql volatile security definer set search_path = '' as $$
begin
  update horsegpt.support_tickets t set emailed_at = coalesce(t.emailed_at, now())
  where t.id = p_ticket and (t.user_id = (select auth.uid()) or horsegpt.is_admin()) and horsegpt.is_member();
  if not found then raise exception 'Ticket not found' using errcode = '42501'; end if;
end $$;

create or replace function horsegpt.admin_support_tickets(p_status text default null)
returns table (id uuid, ticket_no bigint, topic text, subject text, status text, via text, member_name text, member_email text,
               error_id text, page_url text, about_child boolean, due_at timestamptz, overdue boolean, emailed_at timestamptz,
               created_at timestamptz, updated_at timestamptz, message_count int)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not horsegpt.is_admin() then raise exception 'Only an admin can see support tickets' using errcode = '42501'; end if;
  return query
    select t.id, t.ticket_no, t.topic, t.subject, t.status, t.via,
           coalesce((select a.first_name || ' ' || a.last_name from horsegpt.accounts a where a.user_id = t.user_id), 'UNKNOWN'),
           (select u.email from auth.users u where u.id = t.user_id),
           t.error_id, t.page_url, t.about_child, t.due_at, t.status <> 'closed' and t.due_at < now(), t.emailed_at,
           t.created_at, t.updated_at,
           (select count(*)::int from horsegpt.support_messages m where m.ticket_id = t.id)
    from horsegpt.support_tickets t
    where (p_status is null and t.status <> 'closed') or t.status = p_status
    order by t.due_at nulls last, t.created_at limit 500;
end $$;

-- Admin reply or internal note. p_status: open | waiting | closed.
create or replace function horsegpt.admin_support_reply(p_ticket uuid, p_body text, p_internal boolean default false,
                                                        p_status text default 'waiting', p_ai_drafted boolean default false)
returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare v_id uuid;
begin
  if not horsegpt.is_admin() then raise exception 'Only an admin can answer tickets' using errcode = '42501'; end if;
  if p_status not in ('open', 'waiting', 'closed') then raise exception 'Unknown status' using errcode = '22023'; end if;
  if not exists (select 1 from horsegpt.support_tickets t where t.id = p_ticket) then
    raise exception 'Ticket not found' using errcode = '22023';
  end if;
  insert into horsegpt.support_messages (ticket_id, author_id, from_support, internal, ai_drafted, body)
  values (p_ticket, (select auth.uid()), true, coalesce(p_internal, false), coalesce(p_ai_drafted, false), btrim(p_body))
  returning id into v_id;
  if not coalesce(p_internal, false) then
    update horsegpt.support_tickets t set status = p_status, first_reply_at = coalesce(t.first_reply_at, now()),
      closed_at = case when p_status = 'closed' then now() else null end
    where t.id = p_ticket;
  end if;
  return v_id;
end $$;

-- Member's own request. Delete needs a separate Yes/No answer about hiding their name on results pages (SUP-09).
create or replace function horsegpt.data_request_create(p_kind text, p_details text default null, p_hide_name boolean default null)
returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare v_id uuid;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  if p_kind = 'delete' and p_hide_name is null then
    raise exception 'HG_HIDE_NAME_ANSWER: answer Yes or No about hiding your name on results pages' using errcode = '22023';
  end if;
  insert into horsegpt.data_requests (user_id, kind, details, hide_name_on_results)
  values ((select auth.uid()), p_kind, nullif(left(btrim(coalesce(p_details, '')), 2000), ''), p_hide_name)
  on conflict (user_id, kind) where status in ('open', 'in_progress') do update set details = excluded.details,
    hide_name_on_results = excluded.hide_name_on_results
  returning id into v_id;
  return v_id;
end $$;

-- Admin logs a request that came by email from someone without an account.
create or replace function horsegpt.admin_data_request_log(p_email text, p_kind text, p_details text default null)
returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare v_id uuid;
begin
  if not horsegpt.is_admin() then raise exception 'Only an admin can log data requests' using errcode = '42501'; end if;
  insert into horsegpt.data_requests (requester_email, kind, details, handled_by)
  values (lower(btrim(p_email)), p_kind, nullif(left(btrim(coalesce(p_details, '')), 2000), ''), (select auth.uid()))
  returning id into v_id;
  return v_id;
end $$;

create or replace function horsegpt.admin_data_requests(p_status text default null)
returns table (id uuid, member_name text, email text, kind text, details text, hide_name_on_results boolean, status text,
               due_at timestamptz, overdue boolean, created_at timestamptz, done_at timestamptz, admin_note text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not horsegpt.is_admin() then raise exception 'Only an admin can see data requests' using errcode = '42501'; end if;
  return query
    select d.id, (select a.first_name || ' ' || a.last_name from horsegpt.accounts a where a.user_id = d.user_id),
           coalesce(d.requester_email, (select u.email from auth.users u where u.id = d.user_id)),
           d.kind, d.details, d.hide_name_on_results, d.status, d.due_at,
           d.status in ('open', 'in_progress') and d.due_at < now(), d.created_at, d.done_at, d.admin_note
    from horsegpt.data_requests d
    where (p_status is null and d.status in ('open', 'in_progress')) or d.status = p_status
    order by d.due_at limit 500;
end $$;

create or replace function horsegpt.admin_data_request_set(p_id uuid, p_status text, p_note text default null)
returns void language plpgsql volatile security definer set search_path = '' as $$
begin
  if not horsegpt.is_admin() then raise exception 'Only an admin can update data requests' using errcode = '42501'; end if;
  update horsegpt.data_requests d set status = p_status, handled_by = (select auth.uid()),
    admin_note = coalesce(nullif(left(btrim(coalesce(p_note, '')), 1000), ''), d.admin_note),
    done_at = case when p_status in ('done', 'refused') then now() else null end
  where d.id = p_id;
  if not found then raise exception 'HG_NOT_FOUND: no such request' using errcode = '22023'; end if;
end $$;

-- support screenshots: private bucket, each member's own folder; admins can view.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('support', 'support', false, 10485760, array['image/jpeg', 'image/png', 'image/webp', 'application/pdf'])
on conflict (id) do nothing;
create policy horsegpt_support_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'support' and (storage.foldername(name))[1] = (select auth.uid())::text and horsegpt.is_member());
create policy horsegpt_support_select on storage.objects for select to authenticated
  using (bucket_id = 'support' and ((storage.foldername(name))[1] = (select auth.uid())::text or horsegpt.is_admin()));
create policy horsegpt_support_delete on storage.objects for delete to authenticated
  using (bucket_id = 'support' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- ===========================================================================
-- 14. ROW-LEVEL SECURITY on the new horsegpt tables
-- ===========================================================================
alter table horsegpt.plan_limits enable row level security;       alter table horsegpt.plan_limits force row level security;
alter table horsegpt.feature_switches enable row level security;  alter table horsegpt.feature_switches force row level security;
alter table horsegpt.ai_jobs enable row level security;           alter table horsegpt.ai_jobs force row level security;
alter table horsegpt.prompts enable row level security;           alter table horsegpt.prompts force row level security;
alter table horsegpt.ai_helpers enable row level security;        alter table horsegpt.ai_helpers force row level security;
alter table horsegpt.helper_questions enable row level security;  alter table horsegpt.helper_questions force row level security;
alter table horsegpt.ai_usage enable row level security;          alter table horsegpt.ai_usage force row level security;
alter table horsegpt.ai_alerts enable row level security;         alter table horsegpt.ai_alerts force row level security;
alter table horsegpt.answer_cache enable row level security;      alter table horsegpt.answer_cache force row level security;
alter table horsegpt.answer_feedback enable row level security;   alter table horsegpt.answer_feedback force row level security;
alter table horsegpt.answer_reports enable row level security;    alter table horsegpt.answer_reports force row level security;
alter table horsegpt.research_jobs enable row level security;     alter table horsegpt.research_jobs force row level security;
alter table horsegpt.fact_proposals enable row level security;    alter table horsegpt.fact_proposals force row level security;
alter table horsegpt.saved_alerts enable row level security;      alter table horsegpt.saved_alerts force row level security;
alter table horsegpt.glossary_terms enable row level security;    alter table horsegpt.glossary_terms force row level security;
alter table horsegpt.help_articles enable row level security;     alter table horsegpt.help_articles force row level security;
alter table horsegpt.support_tickets enable row level security;   alter table horsegpt.support_tickets force row level security;
alter table horsegpt.support_messages enable row level security;  alter table horsegpt.support_messages force row level security;
alter table horsegpt.data_requests enable row level security;     alter table horsegpt.data_requests force row level security;

-- Settings tables: members read (what they need), admins write.
create policy plan_limits_select on horsegpt.plan_limits for select to authenticated using (horsegpt.is_member());
create policy plan_limits_admin_insert on horsegpt.plan_limits for insert to authenticated with check (horsegpt.is_admin());
create policy plan_limits_admin_update on horsegpt.plan_limits for update to authenticated using (horsegpt.is_admin()) with check (horsegpt.is_admin());
create policy plan_limits_admin_delete on horsegpt.plan_limits for delete to authenticated using (horsegpt.is_admin());

create policy feature_switches_select on horsegpt.feature_switches for select to authenticated
  using (horsegpt.is_admin() or (members_can_read and horsegpt.is_member()));
create policy feature_switches_admin_insert on horsegpt.feature_switches for insert to authenticated with check (horsegpt.is_admin());
create policy feature_switches_admin_update on horsegpt.feature_switches for update to authenticated using (horsegpt.is_admin()) with check (horsegpt.is_admin());
create policy feature_switches_admin_delete on horsegpt.feature_switches for delete to authenticated using (horsegpt.is_admin());

create policy ai_jobs_select on horsegpt.ai_jobs for select to authenticated using (horsegpt.is_admin() or (enabled and horsegpt.is_member()));
create policy ai_jobs_admin_insert on horsegpt.ai_jobs for insert to authenticated with check (horsegpt.is_admin());
create policy ai_jobs_admin_update on horsegpt.ai_jobs for update to authenticated using (horsegpt.is_admin()) with check (horsegpt.is_admin());
create policy ai_jobs_admin_delete on horsegpt.ai_jobs for delete to authenticated using (horsegpt.is_admin());

create policy prompts_admin_select on horsegpt.prompts for select to authenticated using (horsegpt.is_admin());

create policy ai_helpers_select on horsegpt.ai_helpers for select to authenticated using (horsegpt.is_admin() or (enabled and horsegpt.is_member()));
create policy ai_helpers_admin_insert on horsegpt.ai_helpers for insert to authenticated with check (horsegpt.is_admin());
create policy ai_helpers_admin_update on horsegpt.ai_helpers for update to authenticated using (horsegpt.is_admin()) with check (horsegpt.is_admin());
create policy ai_helpers_admin_delete on horsegpt.ai_helpers for delete to authenticated using (horsegpt.is_admin());

create policy helper_questions_select on horsegpt.helper_questions for select to authenticated using (horsegpt.is_admin() or (active and horsegpt.is_member()));
create policy helper_questions_admin_insert on horsegpt.helper_questions for insert to authenticated with check (horsegpt.is_admin());
create policy helper_questions_admin_update on horsegpt.helper_questions for update to authenticated using (horsegpt.is_admin()) with check (horsegpt.is_admin());
create policy helper_questions_admin_delete on horsegpt.helper_questions for delete to authenticated using (horsegpt.is_admin());

create policy ai_usage_admin_select on horsegpt.ai_usage for select to authenticated using (horsegpt.is_admin());
create policy ai_alerts_admin_select on horsegpt.ai_alerts for select to authenticated using (horsegpt.is_admin());
create policy ai_alerts_admin_update on horsegpt.ai_alerts for update to authenticated using (horsegpt.is_admin()) with check (horsegpt.is_admin());
create policy answer_cache_admin_select on horsegpt.answer_cache for select to authenticated using (horsegpt.is_admin());
create policy answer_cache_admin_delete on horsegpt.answer_cache for delete to authenticated using (horsegpt.is_admin());

create policy answer_feedback_select on horsegpt.answer_feedback for select to authenticated
  using (giver = (select auth.uid()) or horsegpt.is_admin());
create policy answer_reports_select on horsegpt.answer_reports for select to authenticated
  using (reporter = (select auth.uid()) or horsegpt.is_admin());

create policy research_jobs_select on horsegpt.research_jobs for select to authenticated
  using (asked_by = (select auth.uid()) or horsegpt.is_admin());
create policy fact_proposals_select on horsegpt.fact_proposals for select to authenticated
  using (horsegpt.is_admin() or exists (select 1 from horsegpt.research_jobs r
                                        where r.id = job_id and r.asked_by = (select auth.uid())));

create policy saved_alerts_select on horsegpt.saved_alerts for select to authenticated using (owner_id = (select auth.uid()));
create policy saved_alerts_insert on horsegpt.saved_alerts for insert to authenticated
  with check (owner_id = (select auth.uid()) and horsegpt.is_member());
create policy saved_alerts_update on horsegpt.saved_alerts for update to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy saved_alerts_delete on horsegpt.saved_alerts for delete to authenticated using (owner_id = (select auth.uid()));

create policy glossary_select on horsegpt.glossary_terms for select to authenticated using (horsegpt.is_member());
create policy glossary_admin_insert on horsegpt.glossary_terms for insert to authenticated with check (horsegpt.is_admin());
create policy glossary_admin_update on horsegpt.glossary_terms for update to authenticated using (horsegpt.is_admin()) with check (horsegpt.is_admin());
create policy glossary_admin_delete on horsegpt.glossary_terms for delete to authenticated using (horsegpt.is_admin());

create policy help_articles_select on horsegpt.help_articles for select to authenticated
  using (horsegpt.is_admin() or (published and horsegpt.is_member()));
create policy help_articles_admin_insert on horsegpt.help_articles for insert to authenticated with check (horsegpt.is_admin());
create policy help_articles_admin_update on horsegpt.help_articles for update to authenticated using (horsegpt.is_admin()) with check (horsegpt.is_admin());
create policy help_articles_admin_delete on horsegpt.help_articles for delete to authenticated using (horsegpt.is_admin());

create policy support_tickets_select on horsegpt.support_tickets for select to authenticated
  using (user_id = (select auth.uid()) or horsegpt.is_admin());
create policy support_messages_select on horsegpt.support_messages for select to authenticated
  using (horsegpt.is_admin() or (not internal and exists (
    select 1 from horsegpt.support_tickets t where t.id = ticket_id and t.user_id = (select auth.uid()))));

create policy data_requests_select on horsegpt.data_requests for select to authenticated
  using (user_id = (select auth.uid()) or horsegpt.is_admin());

-- ===========================================================================
-- 15. GRANTS (RLS still decides rows). anon gets nothing.
-- ===========================================================================
revoke all on horsegpt.plan_limits, horsegpt.feature_switches, horsegpt.ai_jobs, horsegpt.prompts, horsegpt.ai_helpers,
  horsegpt.helper_questions, horsegpt.ai_usage, horsegpt.ai_alerts, horsegpt.answer_cache, horsegpt.answer_feedback,
  horsegpt.answer_reports, horsegpt.research_jobs, horsegpt.fact_proposals, horsegpt.saved_alerts, horsegpt.glossary_terms,
  horsegpt.help_articles, horsegpt.support_tickets, horsegpt.support_messages, horsegpt.data_requests
  from public, anon, authenticated;
grant select, insert, update, delete on horsegpt.plan_limits, horsegpt.feature_switches, horsegpt.ai_jobs,
  horsegpt.ai_helpers, horsegpt.glossary_terms to authenticated;
grant select, insert (area_code, qkey, version, question, answer_kind, choices, sort, active), update (question, answer_kind, choices, sort, active),
  delete on horsegpt.helper_questions to authenticated;
grant select, insert (slug, title, body, area, screen_path, sort, published),
  update (slug, title, body, area, screen_path, sort, published), delete on horsegpt.help_articles to authenticated;
grant select on horsegpt.prompts, horsegpt.ai_usage, horsegpt.answer_feedback, horsegpt.answer_reports,
  horsegpt.research_jobs, horsegpt.fact_proposals, horsegpt.support_tickets, horsegpt.support_messages,
  horsegpt.data_requests to authenticated;
grant select, update (seen_at) on horsegpt.ai_alerts to authenticated;
grant select, delete on horsegpt.answer_cache to authenticated;
grant select, insert (query, target_kind, target_ref, channel), update (query, target_kind, target_ref, channel, paused), delete
  on horsegpt.saved_alerts to authenticated;
grant all on horsegpt.plan_limits, horsegpt.feature_switches, horsegpt.ai_jobs, horsegpt.prompts, horsegpt.ai_helpers,
  horsegpt.helper_questions, horsegpt.ai_usage, horsegpt.ai_alerts, horsegpt.answer_cache, horsegpt.answer_feedback,
  horsegpt.answer_reports, horsegpt.research_jobs, horsegpt.fact_proposals, horsegpt.saved_alerts, horsegpt.glossary_terms,
  horsegpt.help_articles, horsegpt.support_tickets, horsegpt.support_messages, horsegpt.data_requests to service_role;

-- Functions: first take every new/replaced function away from public, anon and authenticated, then grant
-- the member-callable ones to authenticated, and the server-only ones to service_role.
do $$
declare r record;
  v_all text[] := array['stamp_updated_by', 'add_business_days', 'plan_of', 'ai_budget_state', 'chat_quota', 'chat_limits',
    'chat_list', 'chat_messages', 'chat_new', 'chat_add_message', 'chat_message_meta', 'chat_update', 'chat_move',
    'chat_truncate', 'chat_search', 'chat_export_all', 'chat_delete_all', 'chat_set_citations', 'chat_citations',
    'chat_citation_check', 'project_create', 'project_update', 'project_delete', 'project_list', 'project_share',
    'project_unshare', 'project_leave', 'project_members', 'project_add_item', 'project_remove_item', 'project_items',
    'memory_list', 'memory_context', 'memory_add', 'memory_update', 'memory_delete', 'memory_clear', 'settings_get',
    'settings_set', 'doc_save', 'doc_list', 'doc_get', 'doc_delete', 'share_create', 'share_list', 'share_revoke',
    'share_view', 'share_continue', 'answer_feedback_set', 'admin_answer_feedback_summary', 'answer_report_create',
    'admin_answer_reports', 'admin_answer_report_resolve', 'ai_job_picker', 'ai_job_config', 'ai_usage_log',
    'admin_ai_usage', 'prompt_get', 'prompt_publish', 'prompt_activate', 'cache_get', 'cache_put', 'research_request',
    'research_job_set', 'fact_propose', 'fact_review', 'guard_saved_alerts', 'help_search',
    'support_ticket_create', 'support_ticket_reply', 'support_ticket_close', 'support_ticket_mark_emailed',
    'admin_support_tickets', 'admin_support_reply', 'data_request_create', 'admin_data_request_log',
    'admin_data_requests', 'admin_data_request_set', 'chat_housekeeping'];
  v_member text[] := array['chat_quota', 'chat_limits', 'chat_list', 'chat_messages', 'chat_new', 'chat_add_message',
    'chat_message_meta', 'chat_update', 'chat_move', 'chat_truncate', 'chat_search', 'chat_export_all', 'chat_delete_all',
    'chat_set_citations', 'chat_citations', 'chat_citation_check', 'project_create', 'project_update', 'project_delete',
    'project_list', 'project_share', 'project_unshare', 'project_leave', 'project_members', 'project_add_item',
    'project_remove_item', 'project_items', 'memory_list', 'memory_context', 'memory_add', 'memory_update', 'memory_delete',
    'memory_clear', 'settings_get', 'settings_set', 'doc_save', 'doc_list', 'doc_get', 'doc_delete', 'share_create',
    'share_list', 'share_revoke', 'share_view', 'share_continue', 'answer_feedback_set', 'admin_answer_feedback_summary',
    'answer_report_create', 'admin_answer_reports', 'admin_answer_report_resolve', 'ai_job_picker', 'ai_job_config',
    'ai_usage_log', 'admin_ai_usage', 'prompt_get', 'prompt_publish', 'prompt_activate', 'cache_get', 'cache_put',
    'research_request', 'research_job_set', 'fact_propose', 'fact_review', 'help_search',
    'support_ticket_create', 'support_ticket_reply', 'support_ticket_close', 'support_ticket_mark_emailed',
    'admin_support_tickets', 'admin_support_reply', 'data_request_create', 'admin_data_request_log',
    'admin_data_requests', 'admin_data_request_set'];
  v_server text[] := array['cache_put', 'research_job_set', 'fact_propose'];
begin
  for r in select p.oid::regprocedure as f, p.proname from pg_proc p
           where p.pronamespace = 'horsegpt'::regnamespace and p.proname = any (v_all) loop
    execute format('revoke all on function %s from public, anon, authenticated', r.f);
    if r.proname = any (v_member) then execute format('grant execute on function %s to authenticated', r.f); end if;
    if r.proname = any (v_server) then execute format('grant execute on function %s to service_role', r.f); end if;
  end loop;
  for r in select p.oid::regprocedure as f from pg_proc p
           where p.pronamespace = 'horsegpt_lockbox'::regnamespace and p.proname in ('project_role', 'conv_access') loop
    execute format('revoke all on function %s from public, anon, authenticated', r.f);
  end loop;
end $$;

-- ===========================================================================
-- 16. HOUSEKEEPING (pg_cron when installed): temporary chats live one day; question log two days.
-- ===========================================================================
create or replace function horsegpt.chat_housekeeping()
returns void language plpgsql security definer set search_path = '' as $$
begin
  delete from horsegpt_lockbox.conversations c where c.is_temporary and c.updated_at < now() - interval '1 day';
  delete from horsegpt_lockbox.question_log q where q.asked_at < now() - interval '2 days';
  delete from horsegpt.answer_cache a where a.expires_at < now() - interval '1 day';
end $$;
revoke all on function horsegpt.chat_housekeeping() from public, anon, authenticated;

do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(j.jobid) from cron.job j where j.jobname = 'horsegpt_chat_housekeeping';
    perform cron.schedule('horsegpt_chat_housekeeping', '17 * * * *', 'select horsegpt.chat_housekeeping()');
  end if;
end $$;
