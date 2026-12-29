-- Admin says which AI may do each kind of job: our own computers, cloud accounts, or both, and in what order.
-- Before: with no account added in Admin, every job used cloud accounts and model names written in the code, and nothing in Admin could stop it.
-- Now: one switch (cloud_ai) lets cloud AI be used at all, and one setting for each kind of job says what it may use. Both are logged.
-- The switch starts OFF. Until an account on our own computer is added, no AI answers; papers wait, saved, with their tries left.
-- Our own computer means only an address and a model Admin named in two of the settings; every other one is cloud, whatever the account says.
-- Adds one switch, twelve settings, one column and four functions, and changes one (job_work_left). Changes no saved row. Holds no key.
-- NOT APPLIED: waits for the owner's go by name. Undo: supabase/undo/UNDO_20261226155500_horsegpt_ai_choice.sql

insert into horsegpt.feature_flags (key, enabled, touches_money, description) values
  ('cloud_ai', false, false, 'Cloud AI may be used, for the jobs whose setting allows it (Settings, AI jobs). Off: only AI on our own computers is used, and web search looks at Wikipedia only.')
on conflict (key) do nothing;

insert into horsegpt.system_settings
  (key, value, is_public, owner_only, description, value_kind, min_value, max_value, max_length, nullable, label, category, unit) values
  ('ai_use_chat', '"own_first"'::jsonb, false, false, 'Which AI answers in chat and in the page helper. Cloud counts only while the Cloud AI switch is on.', 'text', null, null, 20, false, 'Chat answers', 'AI jobs', null),
  ('ai_use_search', '"own_first"'::jsonb, false, false, 'Which web search chat may use. Only a cloud account offers one, so with cloud off chat looks at Wikipedia only.', 'text', null, null, 20, false, 'Web search', 'AI jobs', null),
  ('ai_use_papers', '"own_first"'::jsonb, false, false, 'Which AI reads papers, Coggins tests and show flyers. With none, uploaded papers wait, saved.', 'text', null, null, 20, false, 'Reading papers', 'AI jobs', null),
  ('ai_use_facts', '"own_first"'::jsonb, false, false, 'Which AI saves facts from web pages after an answer.', 'text', null, null, 20, false, 'Learning facts', 'AI jobs', null),
  ('ai_use_photos', '"own_first"'::jsonb, false, false, 'Which AI looks at ride videos and horse photos.', 'text', null, null, 20, false, 'Photo and video looks', 'AI jobs', null),
  ('ai_use_ads', '"own_first"'::jsonb, false, false, 'Which AI writes a first draft of an ad. With none, the plain draft from the facts is used.', 'text', null, null, 20, false, 'Ad writer', 'AI jobs', null),
  ('ai_own_hosts', 'null'::jsonb, false, false, 'The addresses of our own computers, with commas between them, like ai.example.com. An AI account counts as our own computer only when its address is here. Everything else is cloud. To name none, write none.', 'text', null, null, 500, true, 'Addresses of our own computers', 'AI jobs', null),
  ('ai_own_models', 'null'::jsonb, false, false, 'The models that run on our own computers, with commas between them. A model that is not here counts as cloud, even on our own computer, because Ollama can pass a model on to its cloud service. To name none, write none.', 'text', null, null, 1000, true, 'Models on our own computers', 'AI jobs', null),
  ('ai_builtin_model_fast', '"deepseek-v4.1-flash"'::jsonb, false, false, 'Quick model on the built-in cloud accounts. Used only while cloud AI is allowed and no cloud account is added here.', 'text', null, null, 120, false, 'Built-in cloud model, quick', 'AI jobs', null),
  ('ai_builtin_model_tools', '"glm-5.4"'::jsonb, false, false, 'Look-up model on the built-in cloud accounts. Used only while cloud AI is allowed and no cloud account is added here.', 'text', null, null, 120, false, 'Built-in cloud model, look-ups', 'AI jobs', null),
  ('ai_builtin_model_deep', '"kimi-k3.1-pro"'::jsonb, false, false, 'Deep model on the built-in cloud accounts. Used only while cloud AI is allowed and no cloud account is added here.', 'text', null, null, 120, false, 'Built-in cloud model, deep', 'AI jobs', null),
  ('ai_builtin_model_vision', '"gemma4:31b"'::jsonb, false, false, 'Photo and paper model on the built-in cloud accounts. Used only while cloud AI is allowed and no cloud account is added here.', 'text', null, null, 120, false, 'Built-in cloud model, photos', 'AI jobs', null)
on conflict (key) do nothing;

insert into horsegpt.setting_definitions (key, app_id, category, value_type, bounds_json, unit, label, help_text, risk_level)
select s.key, 'admin-support', s.category, s.value_kind, jsonb_build_object('max_length', s.max_length), s.unit, s.label, s.description, 'low'
  from horsegpt.system_settings s where s.key like 'ai\_use\_%' or s.key like 'ai\_builtin\_model\_%' or s.key like 'ai\_own\_%'
on conflict (key) do nothing;

alter table horsegpt.system_settings add constraint system_settings_ai_use
  check (key not like 'ai\_use\_%' or (value #>> '{}') in ('off', 'own', 'own_first', 'cloud_first', 'cloud')),
  add constraint system_settings_ai_own check (key not in ('ai_own_hosts', 'ai_own_models') or value #>> '{}' is null or case key
    when 'ai_own_hosts' then lower(value #>> '{}') ~ '^[a-z0-9., -]*$' and lower(value #>> '{}') !~ '(^|[ ,.])(ollama|openai|anthropic|googleapis)\.com\.*([ ,]|$)'
    else lower(value #>> '{}') !~ '[-:]cloud([ ,]|$)' end);

-- Where an account runs. Every account is a cloud one until Admin says it is our own computer; a known AI company's address never is.
alter table horsegpt.ai_accounts
  add column runs_on text not null default 'cloud' check (runs_on in ('own', 'cloud')),
  add constraint ai_accounts_own_plain_address check (runs_on = 'cloud' or (base_url ~* '^https://[a-z0-9]([a-z0-9.-]*[a-z0-9])?(:[0-9]{1,5})?(/[^?#%\\]*)?$'
    and base_url !~* '^https://([^/:]*\.)?(ollama|openai|anthropic|googleapis)\.com(:|/|$)'));

create or replace function horsegpt.admin_set_ai_account_place(p_id uuid, p_runs_on text, p_reason text)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare v_old text;
begin
  perform horsegpt.ai_admin_guard(p_reason);
  select a.runs_on into v_old from horsegpt.ai_accounts a where a.id = p_id for update;
  if not found then raise exception 'HG_NOT_FOUND' using errcode = 'P0002'; end if;
  if v_old = p_runs_on then return; end if;
  update horsegpt.ai_accounts set runs_on = p_runs_on, updated_by = (select auth.uid()), updated_at = now() where id = p_id;
  perform horsegpt.audit_write('ai_account.place', 'ai_account', p_id::text, jsonb_build_object('runs_on', v_old),
    jsonb_build_object('runs_on', p_runs_on), p_reason);
end $$;

-- No AI was allowed or could be reached, so nobody looked at the file: back in line with the try given back, and the
-- give-up clock (upload_reader_give_up_hours) stands still while it waits. A file an AI did take and stumbled on keeps the time already on it.
create or replace function horsegpt.extraction_wait(p_job uuid)
returns boolean language plpgsql volatile security definer set search_path = '' as $$
declare v_upload uuid;
begin
  update horsegpt.extraction_jobs j
     set status = 'queued', attempts = greatest(j.attempts - 1, 0), started_at = null, error = 'Waiting for an AI',
         ai_down_since = least(now(), j.ai_down_since + make_interval(mins => coalesce(horsegpt.setting_int('upload_reader_wait_minutes'), 30))),
         run_after = now() + make_interval(mins => coalesce(horsegpt.setting_int('upload_reader_wait_minutes'), 30))
   where j.id = p_job and j.status = 'running' returning j.upload_id into v_upload;
  if v_upload is null then return false; end if;
  update horsegpt.uploads u set status = 'queued' where u.id = v_upload and u.status = 'reading';
  return true;
end $$;

-- Files that failed before go back in line. Answers how many of the asked files are in line now, so the app only promises what is true.
create or replace function horsegpt.upload_read_again(p_owner uuid, p_ids uuid[])
returns integer language plpgsql volatile security definer set search_path = '' as $$
declare v_up uuid; v_job uuid; v_count integer;
begin
  for v_up in select u.id from horsegpt.uploads u
               where u.owner_id = p_owner and (u.id = any(p_ids) or u.batch_id = any(p_ids)) and u.status = 'failed'
               order by u.id for update loop
    v_job := null;
    insert into horsegpt.extraction_jobs (upload_id, owner_id) values (v_up, p_owner) on conflict do nothing returning id into v_job;
    update horsegpt.uploads set status = 'queued' where id = v_up;
    perform horsegpt.records_log(v_up, v_job, 'read_again', null, null, null);
  end loop;
  select count(distinct j.upload_id) into v_count from horsegpt.extraction_jobs j join horsegpt.uploads u on u.id = j.upload_id
   where u.owner_id = p_owner and (u.id = any(p_ids) or u.batch_id = any(p_ids)) and j.status in ('queued', 'running');
  return v_count;
end $$;

-- No AI was there to answer: the question or AI use just counted is given back. At most as many a minute as a member may ask,
-- so sending over and over still meets the limit.
create or replace function horsegpt.ai_use_give_back(p_user uuid, p_what text)
returns boolean language plpgsql volatile security definer set search_path = '' as $$
begin
  if not horsegpt_lockbox.rate_ok('ai_give_back', p_user::text, coalesce(horsegpt.setting_int('chat_per_minute_limit'), 0), interval '1 minute') then return false; end if;
  if p_what = 'question' then
    delete from horsegpt_lockbox.question_log q where q.id = (select l.id from horsegpt_lockbox.question_log l
      join horsegpt_lockbox.links k on k.link_id = l.link_id where k.user_id = p_user and l.asked_at > now() - interval '10 minutes' order by l.asked_at desc limit 1);
  elsif p_what = 'reader' then
    delete from horsegpt_lockbox.rate_hits h where h.row_uuid = (select r.row_uuid from horsegpt_lockbox.rate_hits r
      where r.bucket = 'ai_reader' and r.key_hash = encode(extensions.digest(p_user::text, 'sha256'), 'hex') and r.hit_at > now() - interval '10 minutes' order by r.hit_at desc limit 1);
  else raise exception 'HG_BAD_VALUE: what' using errcode = '22023';
  end if;
  return found;
end $$;

-- The list of work left, as before, but a paper waiting for an AI isn't late until its next look is due.
create or replace function horsegpt.job_work_left()
returns table (job_name text, label text, every_minutes integer, waiting_since timestamptz, drops_after interval, mark uuid)
language sql stable security definer set search_path = '' as $$
  select 'care-reminders', 'Care reminders', 5,
    (select min(n.due_at) from horsegpt.care_notifications n where n.status = 'pending' and n.due_at <= now()), null::interval, null::uuid
  union all select 'booking-reminders', 'Booking reminders', 60,
    (select min(greatest(b.starts_at - interval '24 hours', b.updated_at)) from horsegpt.offer_bookings b
      where b.status = 'confirmed' and b.reminded_at is null and b.starts_at between now() and now() + interval '24 hours'), interval '24 hours', null
  union all select 'daily-reminders', 'Invite and profile reminders', 1440,
    least((select min(greatest(i.expires_at - interval '3 days', i.created_at)) from horsegpt.invite_links i
            where i.used_at is null and i.revoked_at is null and i.expiry_reminded_at is null and i.created_by is not null
              and i.expires_at between now() and now() + interval '3 days'),
          (select min(a.remind_at) from horsegpt.add_later a where a.done_at is null and a.remind_at <= now() and a.reminded_at is null)), interval '3 days', null
  union all select 'sales-closing', 'Closing ended auctions and ads', 1,
    least((select min(l.ends_at) from horsegpt.auction_lots l join horsegpt.auctions a on a.id = l.auction_id
            where l.status = 'open' and a.status = 'live' and l.ends_at <= now()),
          (select min(s.expires_at) from horsegpt.listings s where s.status = 'active' and s.expires_at <= now())), null, null
  union all select 'results-publishing', 'Publishing results on time', 10,
    (select min(u.publish_at) from horsegpt.result_uploads u where u.status = 'confirmed' and u.publish_at <= now()), null, null
  union all select 'chat-clean-up', 'Clearing old chat data', 60,
    least((select min(c.updated_at) + interval '1 day' from horsegpt_lockbox.conversations c where c.is_temporary and c.updated_at < now() - interval '1 day'),
          (select min(q.asked_at) + interval '2 days' from horsegpt_lockbox.question_log q where q.asked_at < now() - interval '2 days'),
          (select min(a.expires_at) + interval '1 day' from horsegpt.answer_cache a where a.expires_at < now() - interval '1 day')), null, null
  union all select 'limit-clean-up', 'Clearing old limit counts', 60,
    (select min(h.hit_at) + interval '1 day' from horsegpt_lockbox.rate_hits h where h.hit_at < now() - interval '1 day'), null, null
  union all select 'search-index', 'Updating the search index', 10,
    case when k.kept then w.waiting_since when exists (select 1 from horsegpt.wiki_dirty) then now() end, null,
    case when k.kept then w.mark else (select d.row_uuid from horsegpt.wiki_dirty d limit 1) end
    from (select 1) one left join horsegpt.job_watch w on w.job_name = 'search-index'
    cross join lateral (select exists (select 1 from horsegpt.wiki_dirty d where d.row_uuid = w.mark) as kept) k
  union all select 'closed-accounts', 'Removing closed accounts', 1440,
    (select min(a.reactivate_until) from horsegpt.accounts a where a.status = 'closed' and a.reactivate_until <= now()), null, null
    where coalesce((select (s.value #>> '{}')::boolean from horsegpt.system_settings s where s.key = 'delete_closed_accounts'), false)
  union all select 'paper-reading', 'Reading uploaded papers', 5,
    case when horsegpt.setting_int('upload_reader_batch') > 0 and not horsegpt.flag_on('stop_ai') then
      (select min(case when j.error = 'Waiting for an AI' then j.run_after else j.created_at end) from horsegpt.extraction_jobs j
        where (j.status = 'queued' and (j.error is distinct from 'Waiting for an AI' or j.run_after <= now())) or (j.status = 'running' and j.started_at < now() - interval '15 minutes')) end, null, null
  union all select 'emails', 'Reminder and notice emails', 5,
    case when horsegpt.member_emails_on() then
      -- A job that runs but has no key for the email service has never begun: that counts as waiting since it first ran.
      least((select e.asked_at from horsegpt_lockbox.email_start e where e.started_at is null),
            (select min(b.due_at) from horsegpt.svc_reminder_emails(1000) b),
            (select min(n.created_at + make_interval(mins => coalesce(horsegpt.setting_int('notice_email_wait_minutes'), 5)))
               from horsegpt.notifications n join auth.users u on u.id = n.user_id and u.email is not null
               join horsegpt.accounts a on a.user_id = n.user_id and a.status = 'active'
              where n.email_state = 'pending' and n.read_at is null and n.created_at > horsegpt.email_cutoff()
                and n.created_at <= now() - make_interval(mins => coalesce(horsegpt.setting_int('notice_email_wait_minutes'), 5)))) end,
    now() - horsegpt.email_cutoff(), null
  union all select 'rule-pages', 'Looking at rule-book pages', 60,
    (select min(p.next_check) from horsegpt.rulebook_watch_pages p join horsegpt.ingest_scrapers s on s.slug = 'rulebook_watch' and s.enabled
      where p.active and p.next_check <= now()), null, null
  union all select 'phone-alerts', 'Alerts on phones', 1,
    case when horsegpt.phone_alerts_on() then (select min(q.next_at) from horsegpt_lockbox.push_queue q where q.next_at <= now()) end, null, null
$$;

revoke all on function horsegpt.admin_set_ai_account_place(uuid, text, text) from public, anon;
grant execute on function horsegpt.admin_set_ai_account_place(uuid, text, text) to authenticated;
revoke all on function horsegpt.extraction_wait(uuid) from public, anon, authenticated;
grant execute on function horsegpt.extraction_wait(uuid) to service_role;
revoke all on function horsegpt.upload_read_again(uuid, uuid[]) from public, anon, authenticated;
grant execute on function horsegpt.upload_read_again(uuid, uuid[]) to service_role;
revoke all on function horsegpt.ai_use_give_back(uuid, text) from public, anon, authenticated;
grant execute on function horsegpt.ai_use_give_back(uuid, text) to service_role;
