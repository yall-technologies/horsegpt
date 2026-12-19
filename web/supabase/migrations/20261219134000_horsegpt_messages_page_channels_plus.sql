-- Messages (BarnLine) change file M20: page channels plus (BarnLine spec v2 BL-35, B-083 to B-089; build package W35).
--   1. Questions in a page channel: the team asks ("Which stallion video next?"), with choices (a poll; results live
--      for everyone) or open answers (the team reads them; followers see how many answered).
--   2. QR code to follow a page channel: one token per page (the team can make a new one); scanning opens the page's
--      channel with Follow. People who aren't members yet go through a tracked invite (InviteClub, join-up).
--   3. Followers suggest a post (text, photos): the team posts it (edited or as is) or declines. A page may later price
--      featured suggestions through Plans and Billing (price_ref stays empty until that door exists).
--   4. Auto-translate page updates: the translation of a public update is kept per language so each follower doesn't
--      pay for it again (page updates are public posts; private messages are never kept).
--   5. Page directory: pages with a channel, by kind and words, most followed first.
--   6. Media updates: photos, video notes and voice (with transcripts) posted by the team reach followers like text.
-- Undo: undo/UNDO_20261219134000_horsegpt_messages_page_channels_plus.sql (removes the functions, settings and
-- switches; new tables stay unused).
-- Touches horsegpt and horsegpt_lockbox only. Nothing in mail, fleet_ops or yalls_id.

-- 1. Tables.
create table if not exists horsegpt_lockbox.page_questions (
  id uuid primary key default gen_random_uuid(),
  page_id uuid not null references horsegpt.profiles (id) on delete cascade,
  message_id uuid references horsegpt_lockbox.dm_messages (id) on delete set null,
  question text not null check (char_length(btrim(question)) between 2 and 300),
  choices jsonb check (choices is null or (jsonb_typeof(choices) = 'array' and jsonb_array_length(choices) between 2 and 10)),
  created_by uuid references horsegpt_lockbox.links (link_id) on delete set null,
  created_at timestamptz not null default now(),
  closed_at timestamptz
);
create table if not exists horsegpt_lockbox.page_answers (
  question_id uuid not null references horsegpt_lockbox.page_questions (id) on delete cascade,
  link_id uuid not null references horsegpt_lockbox.links (link_id) on delete cascade,
  choice smallint,
  answer text check (answer is null or char_length(answer) between 1 and 500),
  created_at timestamptz not null default now(),
  primary key (question_id, link_id),
  check (choice is not null or answer is not null)
);
create table if not exists horsegpt_lockbox.channel_qr_tokens (
  page_id uuid primary key references horsegpt.profiles (id) on delete cascade,
  token text not null unique check (token ~ '^[A-Za-z0-9_-]{16,64}$'),
  refreshed_at timestamptz not null default now()
);
create table if not exists horsegpt_lockbox.page_suggestions (
  id uuid primary key default gen_random_uuid(),
  page_id uuid not null references horsegpt.profiles (id) on delete cascade,
  link_id uuid not null references horsegpt_lockbox.links (link_id) on delete cascade,
  body text check (body is null or char_length(body) <= 2000),
  pieces jsonb not null default '[]'::jsonb check (jsonb_typeof(pieces) = 'array' and jsonb_array_length(pieces) <= 10),
  status text not null default 'pending' check (status in ('pending', 'posted', 'declined')),
  price_ref uuid,
  decided_by uuid references horsegpt_lockbox.links (link_id) on delete set null,
  decided_at timestamptz,
  message_id uuid references horsegpt_lockbox.dm_messages (id) on delete set null,
  created_at timestamptz not null default now(),
  check (coalesce(char_length(btrim(body)), 0) > 0 or jsonb_array_length(pieces) > 0)
);
create index if not exists page_suggestions_page on horsegpt_lockbox.page_suggestions (page_id, status, created_at);
create table if not exists horsegpt_lockbox.page_update_translations (
  message_id uuid not null references horsegpt_lockbox.dm_messages (id) on delete cascade,
  lang text not null check (lang ~ '^[a-z]{2}(-[A-Z]{2})?$'),
  body text not null check (char_length(body) <= 10000),
  created_at timestamptz not null default now(),
  primary key (message_id, lang)
);
alter table horsegpt_lockbox.page_questions enable row level security;
alter table horsegpt_lockbox.page_answers enable row level security;
alter table horsegpt_lockbox.channel_qr_tokens enable row level security;
alter table horsegpt_lockbox.page_suggestions enable row level security;
alter table horsegpt_lockbox.page_update_translations enable row level security;

insert into horsegpt.system_settings
  (key, value, is_public, owner_only, description, value_kind, min_value, max_value, nullable, label, category, unit) values
  ('messages_suggestions_daily_limit', '10'::jsonb, false, true,
   'How many posts one member can suggest to pages in a day.', 'integer', 1, 1000, false, 'Suggestions a day', 'Messages', 'suggestions'),
  ('messages_page_directory_size', '50'::jsonb, false, true,
   'How many pages the page directory shows at once.', 'integer', 5, 200, false, 'Pages per directory screen', 'Messages', 'pages')
on conflict (key) do nothing;
insert into horsegpt.feature_switches (key, enabled, members_can_read, note) values
  ('messages_page_questions_on', true, true, 'Messages: off hides Ask a question in page channels (answers are kept).'),
  ('messages_page_qr_on', true, true, 'Messages: off hides the follow QR code for pages.'),
  ('messages_page_suggestions_on', true, true, 'Messages: off hides Suggest a post (waiting suggestions are kept).'),
  ('messages_page_translate_on', true, true, 'Messages: off stops translating page updates for followers.'),
  ('messages_page_directory_on', true, true, 'Messages: off hides the page directory.')
on conflict (key) do nothing;

-- 2. Media updates (same reach as text updates).
create function horsegpt.page_update_media(p_page uuid, p_body text, p_pieces jsonb, p_client_id uuid default null) returns uuid
  language plpgsql security definer set search_path = ''
as $$
declare v_uid uuid := (select auth.uid()); v_t uuid; v_msg uuid; v_name text; v_n int := 0; r record;
begin
  if not horsegpt.is_team_member(p_page) then raise exception 'HG_NOT_TEAM: only the page team' using errcode = '42501'; end if;
  v_t := horsegpt.dm_page_open(p_page);
  if p_client_id is not null then
    select d.id into v_msg from horsegpt_lockbox.dm_messages d where d.sender_link = horsegpt_lockbox.my_link() and d.client_id = p_client_id;
    if v_msg is not null then return v_msg; end if;
  end if;
  v_msg := horsegpt.dm_send_ex(v_t, nullif(btrim(coalesce(p_body, '')), ''), p_pieces, null, p_client_id);
  select p.name into v_name from horsegpt.profiles p where p.id = p_page;
  for r in select f.follower from horsegpt.follows f
           where f.target_kind = 'profile' and f.target_id = p_page and horsegpt.account_active(f.follower) loop
    if not horsegpt.blocked_either(r.follower) then
      v_n := v_n + 1;
      perform horsegpt.notify(r.follower, 'messages', 'page_update', 'New update from ' || coalesce(v_name, 'a page'),
                              null, '/messages/' || v_t, v_uid, 'thread', v_t);
    end if;
  end loop;
  insert into horsegpt_lockbox.page_updates (page_id, sent_by, message_id, in_app_count, text_count)
  values (p_page, horsegpt_lockbox.my_link(), v_msg, v_n, 0);
  return v_msg;
end $$;
alter function horsegpt.page_update_media(uuid, text, jsonb, uuid) owner to postgres;
revoke all on function horsegpt.page_update_media(uuid, text, jsonb, uuid) from public, anon;
grant execute on function horsegpt.page_update_media(uuid, text, jsonb, uuid) to authenticated, service_role;

-- 3. Questions.
create function horsegpt.page_question_ask(p_page uuid, p_question text, p_choices jsonb default null) returns uuid
  language plpgsql security definer set search_path = ''
as $$
declare v_q uuid; v_msg uuid;
begin
  if not horsegpt.dm_switch_on('messages_page_questions_on') then raise exception 'HG_OFF' using errcode = '42501'; end if;
  if not horsegpt.is_team_member(p_page) then raise exception 'HG_NOT_TEAM: only the page team' using errcode = '42501'; end if;
  if p_choices is not null and exists (select 1 from jsonb_array_elements(p_choices) c
                                        where jsonb_typeof(c) <> 'string' or char_length(btrim(c #>> '{}')) not between 1 and 80) then
    raise exception 'HG_BAD_CHOICES: each choice is 1 to 80 letters' using errcode = '22023';
  end if;
  select u.message_id into v_msg from horsegpt.page_update_send(p_page, btrim(p_question), false, null) u;
  insert into horsegpt_lockbox.page_questions (page_id, message_id, question, choices, created_by)
  values (p_page, v_msg, btrim(p_question), p_choices, horsegpt_lockbox.my_link()) returning id into v_q;
  return v_q;
end $$;
alter function horsegpt.page_question_ask(uuid, text, jsonb) owner to postgres;
revoke all on function horsegpt.page_question_ask(uuid, text, jsonb) from public, anon;
grant execute on function horsegpt.page_question_ask(uuid, text, jsonb) to authenticated, service_role;

create function horsegpt.page_question_ok(p_question uuid) returns boolean
  language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from horsegpt_lockbox.page_questions q where q.id = p_question
                   and (horsegpt.is_team_member(q.page_id) or horsegpt.dm_message_ok(q.message_id) is not null));
$$;
alter function horsegpt.page_question_ok(uuid) owner to postgres;
revoke all on function horsegpt.page_question_ok(uuid) from public, anon;
grant execute on function horsegpt.page_question_ok(uuid) to authenticated, service_role;

create function horsegpt.page_answer(p_question uuid, p_choice integer default null, p_answer text default null) returns void
  language plpgsql security definer set search_path = ''
as $$
declare q record;
begin
  if not horsegpt.page_question_ok(p_question) then raise exception 'HG_NOT_FOLLOWING: follow the page to answer' using errcode = '42501'; end if;
  select * into q from horsegpt_lockbox.page_questions x where x.id = p_question;
  if q.closed_at is not null then raise exception 'HG_CLOSED: this question is closed' using errcode = '22023'; end if;
  if q.choices is not null and (p_choice is null or p_choice not between 0 and jsonb_array_length(q.choices) - 1) then
    raise exception 'HG_BAD_CHOICES: pick one of the choices' using errcode = '22023';
  end if;
  if q.choices is null and nullif(btrim(coalesce(p_answer, '')), '') is null then
    raise exception 'HG_EMPTY: write an answer first' using errcode = '22023';
  end if;
  insert into horsegpt_lockbox.page_answers (question_id, link_id, choice, answer)
  values (p_question, horsegpt_lockbox.my_link(), case when q.choices is not null then p_choice end,
          case when q.choices is null then btrim(p_answer) end)
  on conflict (question_id, link_id) do update set choice = excluded.choice, answer = excluded.answer, created_at = now();
end $$;
alter function horsegpt.page_answer(uuid, integer, text) owner to postgres;
revoke all on function horsegpt.page_answer(uuid, integer, text) from public, anon;
grant execute on function horsegpt.page_answer(uuid, integer, text) to authenticated, service_role;

-- Questions on the updates on screen: choice counts for everyone; open answers' words for the team only.
create function horsegpt.page_questions_for(p_ids uuid[]) returns jsonb
  language sql stable security definer set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', q.id, 'message_id', q.message_id, 'question', q.question, 'choices', q.choices, 'closed', q.closed_at is not null,
    'team', horsegpt.is_team_member(q.page_id),
    'answered', (select count(*) from horsegpt_lockbox.page_answers a where a.question_id = q.id),
    'counts', case when q.choices is not null then (select jsonb_agg((select count(*) from horsegpt_lockbox.page_answers a
                 where a.question_id = q.id and a.choice = i.n) order by i.n) from generate_series(0, jsonb_array_length(q.choices) - 1) i(n)) end,
    'mine', (select jsonb_build_object('choice', a.choice, 'answer', a.answer) from horsegpt_lockbox.page_answers a
              where a.question_id = q.id and a.link_id = horsegpt_lockbox.my_link()),
    'answers', case when horsegpt.is_team_member(q.page_id) and q.choices is null then
      (select jsonb_agg(jsonb_build_object('name', horsegpt.display_name(horsegpt.user_of_link(a.link_id)), 'answer', a.answer) order by a.created_at)
         from horsegpt_lockbox.page_answers a where a.question_id = q.id) end)), '[]'::jsonb)
    from horsegpt_lockbox.page_questions q
   where q.message_id = any (p_ids[1:200]) and horsegpt.page_question_ok(q.id);
$$;
alter function horsegpt.page_questions_for(uuid[]) owner to postgres;
revoke all on function horsegpt.page_questions_for(uuid[]) from public, anon;
grant execute on function horsegpt.page_questions_for(uuid[]) to authenticated, service_role;

create function horsegpt.page_question_close(p_question uuid) returns void
  language plpgsql security definer set search_path = ''
as $$
begin
  if not exists (select 1 from horsegpt_lockbox.page_questions q where q.id = p_question and horsegpt.is_team_member(q.page_id)) then
    raise exception 'HG_NOT_TEAM' using errcode = '42501';
  end if;
  update horsegpt_lockbox.page_questions set closed_at = now() where id = p_question and closed_at is null;
end $$;
alter function horsegpt.page_question_close(uuid) owner to postgres;
revoke all on function horsegpt.page_question_close(uuid) from public, anon;
grant execute on function horsegpt.page_question_close(uuid) to authenticated, service_role;

-- 4. QR to follow.
create function horsegpt.page_qr_token(p_page uuid, p_new boolean default false) returns text
  language plpgsql security definer set search_path = ''
as $$
declare v_token text;
begin
  if not horsegpt.dm_switch_on('messages_page_qr_on') then raise exception 'HG_OFF' using errcode = '42501'; end if;
  if not horsegpt.is_team_member(p_page) then raise exception 'HG_NOT_TEAM' using errcode = '42501'; end if;
  select t.token into v_token from horsegpt_lockbox.channel_qr_tokens t where t.page_id = p_page;
  if v_token is null or coalesce(p_new, false) then
    v_token := replace(gen_random_uuid()::text, '-', '');
    insert into horsegpt_lockbox.channel_qr_tokens (page_id, token) values (p_page, v_token)
    on conflict (page_id) do update set token = excluded.token, refreshed_at = now();
  end if;
  return v_token;
end $$;
alter function horsegpt.page_qr_token(uuid, boolean) owner to postgres;
revoke all on function horsegpt.page_qr_token(uuid, boolean) from public, anon;
grant execute on function horsegpt.page_qr_token(uuid, boolean) to authenticated, service_role;

create function horsegpt.page_qr_open(p_token text) returns table (page_id uuid, name text, slug text, following boolean)
  language sql stable security definer set search_path = ''
as $$
  select p.id, p.name, p.slug, exists (select 1 from horsegpt.follows f where f.follower = auth.uid() and f.target_kind = 'profile' and f.target_id = p.id)
    from horsegpt_lockbox.channel_qr_tokens t join horsegpt.profiles p on p.id = t.page_id
   where t.token = p_token and auth.uid() is not null and horsegpt.dm_switch_on('messages_page_qr_on');
$$;
alter function horsegpt.page_qr_open(text) owner to postgres;
revoke all on function horsegpt.page_qr_open(text) from public, anon;
grant execute on function horsegpt.page_qr_open(text) to authenticated, service_role;

-- 5. Suggestions.
create function horsegpt.page_suggest(p_page uuid, p_body text, p_pieces jsonb default '[]'::jsonb) returns uuid
  language plpgsql security definer set search_path = ''
as $$
declare v_t uuid; v_id uuid; v_me uuid := horsegpt_lockbox.my_link();
begin
  if not horsegpt.dm_switch_on('messages_page_suggestions_on') then raise exception 'HG_OFF' using errcode = '42501'; end if;
  v_t := horsegpt.dm_page_open(p_page);
  if (select count(*) from horsegpt_lockbox.page_suggestions s where s.link_id = v_me and s.created_at > now() - interval '1 day')
     >= horsegpt.setting_int('messages_suggestions_daily_limit') then
    raise exception 'HG_RATE_LIMIT' using errcode = '54000';
  end if;
  if exists (select 1 from jsonb_array_elements(coalesce(p_pieces, '[]'::jsonb)) a
              where a ->> 'kind' not in ('photo', 'video') or not horsegpt.dm_attachment_ok(v_t, auth.uid(), a)) then
    raise exception 'HG_BAD_ATTACHMENT' using errcode = '22023';
  end if;
  insert into horsegpt_lockbox.page_suggestions (page_id, link_id, body, pieces)
  values (p_page, v_me, nullif(btrim(coalesce(p_body, '')), ''), coalesce(p_pieces, '[]'::jsonb)) returning id into v_id;
  perform horsegpt.notify(p.owner_id, 'messages', 'page_suggestion', 'A follower suggested a post', null,
                          '/messages/p/' || p_page || '/suggestions', auth.uid(), 'page', p_page)
     from horsegpt.profiles p where p.id = p_page and p.owner_id is not null;
  return v_id;
end $$;
alter function horsegpt.page_suggest(uuid, text, jsonb) owner to postgres;
revoke all on function horsegpt.page_suggest(uuid, text, jsonb) from public, anon;
grant execute on function horsegpt.page_suggest(uuid, text, jsonb) to authenticated, service_role;

create function horsegpt.page_suggestions_list(p_page uuid)
  returns table (id uuid, from_name text, body text, pieces jsonb, status text, created_at timestamptz)
  language sql stable security definer set search_path = ''
as $$
  select s.id, horsegpt.display_name(horsegpt.user_of_link(s.link_id)), s.body, s.pieces, s.status, s.created_at
    from horsegpt_lockbox.page_suggestions s
   where s.page_id = p_page and horsegpt.is_team_member(p_page)
   order by s.status = 'pending' desc, s.created_at desc limit horsegpt.setting_int('messages_thread_page');
$$;
alter function horsegpt.page_suggestions_list(uuid) owner to postgres;
revoke all on function horsegpt.page_suggestions_list(uuid) from public, anon;
grant execute on function horsegpt.page_suggestions_list(uuid) to authenticated, service_role;

create function horsegpt.page_suggestion_decide(p_id uuid, p_post boolean, p_body text default null) returns uuid
  language plpgsql security definer set search_path = ''
as $$
declare s record; v_msg uuid; v_body text;
begin
  select * into s from horsegpt_lockbox.page_suggestions x where x.id = p_id for update;
  if s is null or not horsegpt.is_team_member(s.page_id) then raise exception 'HG_NOT_TEAM' using errcode = '42501'; end if;
  if s.status <> 'pending' then return s.message_id; end if;
  if not coalesce(p_post, false) then
    update horsegpt_lockbox.page_suggestions set status = 'declined', decided_by = horsegpt_lockbox.my_link(), decided_at = now() where id = p_id;
    return null;
  end if;
  v_body := coalesce(nullif(btrim(coalesce(p_body, '')), ''), s.body, 'A follower shared this');
  select u.message_id into v_msg from horsegpt.page_update_send(s.page_id, v_body, false, null) u;
  if jsonb_array_length(s.pieces) > 0 then
    update horsegpt_lockbox.dm_messages set attachments = s.pieces where id = v_msg;
  end if;
  update horsegpt_lockbox.page_suggestions
     set status = 'posted', decided_by = horsegpt_lockbox.my_link(), decided_at = now(), message_id = v_msg where id = p_id;
  return v_msg;
end $$;
alter function horsegpt.page_suggestion_decide(uuid, boolean, text) owner to postgres;
revoke all on function horsegpt.page_suggestion_decide(uuid, boolean, text) from public, anon;
grant execute on function horsegpt.page_suggestion_decide(uuid, boolean, text) to authenticated, service_role;

-- 6. Kept translations of public page updates.
create function horsegpt.page_translations_get(p_ids uuid[], p_lang text)
  returns table (message_id uuid, body text)
  language sql stable security definer set search_path = ''
as $$
  select t.message_id, t.body from horsegpt_lockbox.page_update_translations t
    join horsegpt_lockbox.dm_messages d on d.id = t.message_id
    join horsegpt_lockbox.dm_threads th on th.id = d.thread_id and th.kind = 'page_channel'
   where t.message_id = any (p_ids[1:200]) and t.lang = p_lang and horsegpt.dm_message_ok(t.message_id) is not null
     and horsegpt.dm_switch_on('messages_page_translate_on');
$$;
alter function horsegpt.page_translations_get(uuid[], text) owner to postgres;
revoke all on function horsegpt.page_translations_get(uuid[], text) from public, anon;
grant execute on function horsegpt.page_translations_get(uuid[], text) to authenticated, service_role;

create function horsegpt.page_translation_put(p_message uuid, p_lang text, p_body text) returns void
  language plpgsql security definer set search_path = ''
as $$
begin
  if not exists (select 1 from horsegpt_lockbox.dm_messages d join horsegpt_lockbox.dm_threads th on th.id = d.thread_id and th.kind = 'page_channel'
                  where d.id = p_message) then
    raise exception 'HG_NOT_PAGE_UPDATE: only public page updates are kept' using errcode = '42501';
  end if;
  insert into horsegpt_lockbox.page_update_translations (message_id, lang, body) values (p_message, p_lang, left(p_body, 10000))
  on conflict (message_id, lang) do nothing;
end $$;
alter function horsegpt.page_translation_put(uuid, text, text) owner to postgres;
revoke all on function horsegpt.page_translation_put(uuid, text, text) from public, anon;
revoke all on function horsegpt.page_translation_put(uuid, text, text) from authenticated;
-- Server only: the app keeps a translation it made itself, so no member can plant text as a page's own update.
grant execute on function horsegpt.page_translation_put(uuid, text, text) to service_role;

-- 7. Page directory (public pages that have a channel).
create function horsegpt.page_directory(p_kind text default null, p_q text default null)
  returns table (page_id uuid, name text, kind text, slug text, followers integer, following boolean)
  language sql stable security definer set search_path = ''
as $$
  select p.id, p.name, p.kind::text, p.slug,
         (select count(*)::int from horsegpt.follows f where f.target_kind = 'profile' and f.target_id = p.id),
         exists (select 1 from horsegpt.follows f where f.follower = auth.uid() and f.target_kind = 'profile' and f.target_id = p.id)
    from horsegpt.profiles p
   where auth.uid() is not null and horsegpt.dm_switch_on('messages_page_directory_on')
     and exists (select 1 from horsegpt_lockbox.dm_threads t where t.kind = 'page_channel' and t.page_id = p.id)
     and (p_kind is null or p.kind::text = p_kind)
     and (coalesce(btrim(p_q), '') = '' or p.name ilike '%' || btrim(p_q) || '%')
     and p.hidden_at is null and (p.owner_id is null or not horsegpt.blocked_either(p.owner_id))
   order by 5 desc, p.name
   limit horsegpt.setting_int('messages_page_directory_size');
$$;
alter function horsegpt.page_directory(text, text) owner to postgres;
revoke all on function horsegpt.page_directory(text, text) from public, anon;
grant execute on function horsegpt.page_directory(text, text) to authenticated, service_role;
