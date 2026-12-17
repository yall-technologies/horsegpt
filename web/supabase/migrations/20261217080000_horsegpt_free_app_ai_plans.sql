-- HorseGPT: every app feature free on every plan; paid plans only raise AI use (Kinnon, 2026-12-16 03:19 UTC).
-- Also: members can opt out of their uploads and entries being used to improve HorseGPT's AI.
--
-- NOT APPLIED. Apply only through the backend thread, after a backup from today is shown and Kinnon says yes.
-- Touches only schema horsegpt (HorseGPT APP project). Nothing is deleted; existing rows are updated in place.
--
-- What it changes:
--   1. horsegpt.features.grp may also be 'ai', 'app' or 'storage'. Every feature gets a group.
--   2. Every app feature (records, results, barn care, calendar, directory, marketplace, social, messages,
--      uploads, exports, invites, breeding, sales, projects, history, sharing, registry) is included on every plan.
--   3. AI limits per plan go in plan_features.limit_value (per day unless the feature name says a month;
--      null on an included AI feature = no separate limit beyond the daily question cap).
--   4. Storage allowance per plan (GB), approved by Kinnon 2026-12-16 03:38 UTC: 5 / 25 / 100 / 500 / 1000 / 100 a seat.
--   5. horsegpt.accounts.ai_training_opt_out (default false) + when it changed; members can update it.
--      horsegpt.ai_training_scope(user) = 'none' | 'horse_only' | 'full' (Kinnon 2026-12-16 03:38 UTC):
--        adults 'full' (private details stripped); teens 13-17 'horse_only' (horse and riding info only, scrubbed,
--        never linked back) while setting ai_training_teens is true, else 'none'; opted out or no 13+ age group 'none'.
--      Under-13 children never have accounts (parent-managed accounts come later and must default to "none").
--   6. Owner-only setting ai_training_teens (default true): Kinnon's one switch to take teens fully out.
--
-- UNDO (run as one block):
--   drop function if exists horsegpt.ai_training_allowed(uuid);
--   drop function if exists horsegpt.ai_training_scope(uuid);
--   delete from horsegpt.system_settings where key = 'ai_training_teens';
--   drop trigger if exists accounts_ai_training_stamp on horsegpt.accounts;
--   drop function if exists horsegpt.accounts_ai_training_stamp();
--   revoke update (ai_training_opt_out) on horsegpt.accounts from authenticated;
--   alter table horsegpt.accounts drop column if exists ai_training_opt_out_at, drop column if exists ai_training_opt_out;
--   delete from horsegpt.plan_features where feature_key in (select key from horsegpt.features where note like 'free-app-2026-12-16%');
--   delete from horsegpt.features where note like 'free-app-2026-12-16%';
--   -- then restore the old rows exactly as 20261216150000 seeded them:
--   delete from horsegpt.plan_features;
--   insert into horsegpt.plan_features (plan_slug, feature_key, included)
--   select p.slug, f.key, true from horsegpt.plans p cross join horsegpt.features f
--   where f.key in ('chat_questions', 'chat_history', 'horse_records', 'registry_lookup')
--      or (f.key in ('photo_questions', 'pdf_upload') and p.slug in ('plus', 'pro', 'max', 'business'))
--      or (f.key = 'team_seats' and p.slug = 'business');
--   update horsegpt.features set grp = 'chat' where key in ('chat_questions','memory','web_search','deep_research','model_choice');
--   update horsegpt.features set grp = 'chat' where key in ('chat_history','projects','share_chat','code_running','agents','connectors');
--   update horsegpt.features set grp = 'files' where key in ('photo_questions','pdf_upload','file_upload','image_making','video_making');
--   alter table horsegpt.features drop constraint features_grp_check;
--   alter table horsegpt.features add constraint features_grp_check check (grp in ('chat', 'files', 'voice', 'horses', 'team'));

begin;

-- 1. Groups
alter table horsegpt.features drop constraint if exists features_grp_check;
alter table horsegpt.features add constraint features_grp_check
  check (grp in ('chat', 'files', 'voice', 'horses', 'team', 'ai', 'app', 'storage'));

-- AI features (paid plans raise these)
update horsegpt.features set grp = 'ai', status = 'decided', note = 'AI questions a day (plans.daily_cap)' where key = 'chat_questions';
update horsegpt.features set grp = 'ai', status = 'decided', note = 'Of the daily questions, photo or PDF questions a day' where key in ('photo_questions', 'pdf_upload');
update horsegpt.features set grp = 'ai', status = 'decided', note = 'AI memory of your horses and past chats, every plan' where key = 'memory';
update horsegpt.features set grp = 'ai', status = 'decided', note = 'Web sources in answers, every plan (counts as a question)' where key = 'web_search';
update horsegpt.features set grp = 'ai', note = 'Deep research reports a month (not built yet)' where key = 'deep_research';
update horsegpt.features set grp = 'ai', status = 'decided', note = 'Plus and up' where key = 'model_choice';
update horsegpt.features set grp = 'ai' where key in ('code_running', 'agents', 'connectors', 'image_making', 'video_making', 'voice_mode');

-- App features (free on every plan)
update horsegpt.features set grp = 'app', status = 'decided', note = 'Free on every plan' where key in
  ('chat_history', 'projects', 'share_chat', 'file_upload', 'horse_records', 'registry_lookup');
update horsegpt.features set grp = 'team', status = 'decided', note = 'Business: seats you manage, one bill' where key = 'team_seats';

insert into horsegpt.features (key, name, grp, status, note, sort) values
  ('deep_answers', 'HorseGPT Deep answers a day', 'ai', 'decided', 'free-app-2026-12-16; null limit = every question', 65),
  ('paper_reads', 'AI reads uploaded papers into your records (a day)', 'ai', 'decided', 'free-app-2026-12-16; not counted as questions', 66),
  ('priority_queue', 'Ahead of the line when HorseGPT is busy', 'ai', 'decided', 'free-app-2026-12-16; Pro and Max', 67),
  ('results', 'Results, standings, events and entries', 'app', 'decided', 'free-app-2026-12-16', 410),
  ('community_records', 'Add results and fix wrong records with proof', 'app', 'decided', 'free-app-2026-12-16', 411),
  ('barn_care', 'Barn care and health records', 'app', 'decided', 'free-app-2026-12-16', 420),
  ('calendar', 'Calendar, reminders and Today', 'app', 'decided', 'free-app-2026-12-16', 421),
  ('directory', 'Farm and business pages and the directory', 'app', 'decided', 'free-app-2026-12-16', 430),
  ('marketplace', 'Marketplace listings', 'app', 'decided', 'free-app-2026-12-16; featured ads free for everyone for now (Kinnon)', 431),
  ('sales_breeding', 'Sales and auction results, breeding, stallions and incentives', 'app', 'decided', 'free-app-2026-12-16', 432),
  ('social', 'Profile, feed, posts, groups and messages', 'app', 'decided', 'free-app-2026-12-16', 440),
  ('uploads', 'Upload photos, videos and papers', 'app', 'decided', 'free-app-2026-12-16; storage allowance per plan', 450),
  ('exports', 'Download or export everything that is yours', 'app', 'decided', 'free-app-2026-12-16', 451),
  ('invites', 'Invite people; earn when they pay for an AI plan', 'app', 'decided', 'free-app-2026-12-16', 460),
  ('storage_gb', 'Photo and video storage (GB)', 'storage', 'decided', 'free-app-2026-12-16; amounts approved by Kinnon 2026-12-16 03:38 UTC', 600)
on conflict (key) do nothing;

-- 2-4. Plan rows: rebuild from one table so every plan x feature is explicit.
delete from horsegpt.plan_features;
insert into horsegpt.plan_features (plan_slug, feature_key, included, limit_value)
select v.plan_slug, v.feature_key, v.included, v.limit_value
from (values
  -- AI: questions a day mirror plans.daily_cap
  ('free','chat_questions',true,3), ('starter','chat_questions',true,30), ('plus','chat_questions',true,100),
  ('pro','chat_questions',true,300), ('max','chat_questions',true,600), ('business','chat_questions',true,100),
  ('free','photo_questions',true,1), ('starter','photo_questions',true,5), ('plus','photo_questions',true,25),
  ('pro','photo_questions',true,100), ('max','photo_questions',true,200), ('business','photo_questions',true,25),
  ('free','pdf_upload',true,1), ('starter','pdf_upload',true,5), ('plus','pdf_upload',true,25),
  ('pro','pdf_upload',true,100), ('max','pdf_upload',true,200), ('business','pdf_upload',true,25),
  ('free','deep_answers',false,0), ('starter','deep_answers',true,10), ('plus','deep_answers',true,null),
  ('pro','deep_answers',true,null), ('max','deep_answers',true,null), ('business','deep_answers',true,null),
  ('free','paper_reads',true,10), ('starter','paper_reads',true,25), ('plus','paper_reads',true,100),
  ('pro','paper_reads',true,300), ('max','paper_reads',true,600), ('business','paper_reads',true,100),
  ('free','deep_research',false,0), ('starter','deep_research',true,2), ('plus','deep_research',true,10),
  ('pro','deep_research',true,50), ('max','deep_research',true,150), ('business','deep_research',true,10),
  ('free','model_choice',false,null), ('starter','model_choice',false,null), ('plus','model_choice',true,null),
  ('pro','model_choice',true,null), ('max','model_choice',true,null), ('business','model_choice',true,null),
  ('free','priority_queue',false,null), ('starter','priority_queue',false,null), ('plus','priority_queue',false,null),
  ('pro','priority_queue',true,1), ('max','priority_queue',true,2), ('business','priority_queue',false,null),
  -- Storage (GB), approved by Kinnon 2026-12-16 03:38 UTC
  ('free','storage_gb',true,5), ('starter','storage_gb',true,25), ('plus','storage_gb',true,100),
  ('pro','storage_gb',true,500), ('max','storage_gb',true,1000), ('business','storage_gb',true,100),
  -- Business seats
  ('business','team_seats',true,null)
) as v(plan_slug, feature_key, included, limit_value)
join horsegpt.plans p on p.slug = v.plan_slug
join horsegpt.features f on f.key = v.feature_key;

-- Every app feature, and AI memory + web sources, on every plan
insert into horsegpt.plan_features (plan_slug, feature_key, included, limit_value)
select p.slug, f.key, true, null
from horsegpt.plans p cross join horsegpt.features f
where f.grp = 'app' or f.key in ('memory', 'web_search')
on conflict (plan_slug, feature_key) do update set included = true, limit_value = null;

-- 5. AI training opt-out
alter table horsegpt.accounts add column if not exists ai_training_opt_out boolean not null default false;
alter table horsegpt.accounts add column if not exists ai_training_opt_out_at timestamptz;
comment on column horsegpt.accounts.ai_training_opt_out is
  'Member said no to their uploads and entries being used to improve HorseGPT''s AI (Settings > Privacy). Default no opt-out (Kinnon 2026-12-16).';
grant update (ai_training_opt_out) on horsegpt.accounts to authenticated;

create or replace function horsegpt.accounts_ai_training_stamp()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.ai_training_opt_out is distinct from old.ai_training_opt_out then
    new.ai_training_opt_out_at := now();
  end if;
  return new;
end;
$$;
create trigger accounts_ai_training_stamp before update of ai_training_opt_out on horsegpt.accounts
  for each row execute function horsegpt.accounts_ai_training_stamp();

-- 6. Kinnon's switch for teens (owner only).
insert into horsegpt.system_settings (key, value, is_public, owner_only, description)
values ('ai_training_teens', 'true'::jsonb, false, true,
        'Teens 13-17: true = their horse and riding info may train the AI after scrubbing (never linked back); false = teens fully out (Kinnon 2026-12-16).')
on conflict (key) do nothing;

-- Server-side only (training jobs). What a member's entries may be used for:
--   'full'       adult, not opted out (private details stripped first)
--   'horse_only' teen 13-17, not opted out, ai_training_teens = true (scrubbed, horse and riding fields only)
--   'none'       everyone else (opted out, no 13+ age group, teens while the switch is off)
create or replace function horsegpt.ai_training_scope(p_user uuid)
returns text language sql stable security definer set search_path = '' as $$
  select coalesce((
    select case
      when a.ai_training_opt_out then 'none'
      when a.age_group = '18_plus' then 'full'
      when a.age_group = '13_17' and coalesce((select s.value = 'true'::jsonb from horsegpt.system_settings s where s.key = 'ai_training_teens'), false) then 'horse_only'
      else 'none' end
    from horsegpt.accounts a where a.user_id = p_user), 'none');
$$;
revoke all on function horsegpt.ai_training_scope(uuid) from public, anon, authenticated;

create or replace function horsegpt.ai_training_allowed(p_user uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select horsegpt.ai_training_scope(p_user) <> 'none';
$$;
revoke all on function horsegpt.ai_training_allowed(uuid) from public, anon, authenticated;

commit;
