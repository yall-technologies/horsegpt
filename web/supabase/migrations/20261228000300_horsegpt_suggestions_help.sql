-- Suggestions from any screen, ranked by votes, answered by staff, with a note to everybody who voted once it is built.
-- Help articles move from code to the table staff can edit. Changes no saved suggestion. Undo: supabase/undo/UNDO_20261228000300_horsegpt_suggestions_help.sql
insert into horsegpt.system_settings (key, value, is_public, owner_only, description, value_kind, min_value, max_value, max_length, nullable, label, category, unit) values
  ('suggestions_per_day', '20'::jsonb, false, false, 'Suggestions one member can send in a day.', 'integer', 1, 500, null, false, 'Suggestions a member can send a day', 'Daily limits', 'suggestions')
on conflict (key) do nothing;
insert into horsegpt.setting_definitions (key, app_id, category, value_type, bounds_json, unit, label, help_text, risk_level)
select s.key, 'admin-support', s.category, s.value_kind, jsonb_build_object('min', s.min_value, 'max', s.max_value), s.unit, s.label, s.description, 'low'
  from horsegpt.system_settings s where s.key = 'suggestions_per_day'
on conflict (key) do nothing;

create table if not exists horsegpt.suggestion_answers (
  suggestion_id uuid primary key references horsegpt.area_suggestions(id) on delete cascade,
  status text not null default 'heard' check (status in ('heard', 'planned', 'building', 'shipped', 'not_now')),
  answer text check (char_length(answer) <= 500),
  app_id text check (char_length(app_id) between 2 and 60),
  same_as uuid references horsegpt.area_suggestions(id) on delete set null,
  answered_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now(),
  check (same_as is distinct from suggestion_id)
);
create index if not exists idx_suggestion_answers_same_as on horsegpt.suggestion_answers (same_as);
create index if not exists idx_suggestion_answers_answered_by on horsegpt.suggestion_answers (answered_by);
alter table horsegpt.suggestion_answers enable row level security;
alter table horsegpt.suggestion_answers force row level security;
revoke all on horsegpt.suggestion_answers from public, anon, authenticated;
comment on table horsegpt.suggestion_answers is 'What staff said about a suggestion: its state, the answer, the app it belongs to, and the one it repeats.';

-- The same daily limit for every way in, the older box on an area page too.
create or replace function horsegpt.suggestion_limit()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from horsegpt.area_suggestions s where s.author_id = new.author_id and s.created_at > now() - interval '1 day') >= horsegpt.setting_int('suggestions_per_day') then
    raise exception 'HG_LIMIT: that is all the suggestions for today' using errcode = '54000';
  end if;
  return new;
end $$;
create trigger area_suggestions_limit before insert on horsegpt.area_suggestions for each row execute function horsegpt.suggestion_limit();

-- The board. Votes on a repeat count for the one it repeats, one vote a person.
create or replace function horsegpt.suggestion_board(p_status text default null, p_area text default null, p_mine boolean default false, p_limit integer default 100)
returns table (id uuid, area text, body text, author_name text, mine boolean, status text, answer text, score bigint, voters bigint, my_vote integer, repeats bigint, created_at timestamptz)
language sql stable security definer set search_path = '' as $$
  with home as (
    select s.id, coalesce(a.same_as, s.id) as home_id from horsegpt.area_suggestions s left join horsegpt.suggestion_answers a on a.suggestion_id = s.id),
  votes as (
    select h.home_id, v.voter_id, sign(sum(v.value))::integer as value from home h join horsegpt.area_suggestion_votes v on v.suggestion_id = h.id group by h.home_id, v.voter_id),
  tally as (select t.home_id, sum(t.value)::bigint as score, count(*)::bigint as voters, max(t.value) filter (where t.voter_id = (select auth.uid())) as mine from votes t group by t.home_id)
  select s.id, s.area, s.body, horsegpt.display_name(s.author_id), s.author_id = (select auth.uid()), coalesce(a.status, 'heard'), a.answer,
         coalesce(t.score, 0), coalesce(t.voters, 0), coalesce(t.mine, 0), (select count(*) from home h where h.home_id = s.id and h.id <> s.id), s.created_at
    from horsegpt.area_suggestions s left join horsegpt.suggestion_answers a on a.suggestion_id = s.id left join tally t on t.home_id = s.id
   where horsegpt.is_member() and a.same_as is null and not horsegpt.blocked_either(s.author_id)
     and (p_status is null or coalesce(a.status, 'heard') = p_status) and (p_area is null or s.area = p_area) and (not coalesce(p_mine, false) or s.author_id = (select auth.uid()))
   order by 8 desc, s.created_at desc limit least(greatest(coalesce(p_limit, 100), 1), 300);
$$;

-- Staff answer one suggestion. Everybody who asked for it or voted it up gets one note in the app when it is built.
create or replace function horsegpt.admin_suggestion_answer(p_id uuid, p_status text, p_answer text, p_app text, p_same_as uuid, p_reason text)
returns integer language plpgsql security definer set search_path = '' as $$
declare v_was horsegpt.suggestion_answers%rowtype; s horsegpt.area_suggestions%rowtype; r record; n integer := 0; v_target uuid := p_same_as;
begin
  if not horsegpt.is_admin() then raise exception 'HG_ADMIN_ONLY' using errcode = '42501'; end if;
  if char_length(btrim(coalesce(p_reason, ''))) < horsegpt.audit_reason_min() then raise exception 'HG_REASON: write why' using errcode = '22023'; end if;
  if p_status is null or p_status not in ('heard', 'planned', 'building', 'shipped', 'not_now') then raise exception 'HG_BAD_VALUE: status' using errcode = '22023'; end if;
  if p_status = 'not_now' and char_length(btrim(coalesce(p_answer, ''))) < 3 then raise exception 'HG_BAD_VALUE: tell them why not' using errcode = '22023'; end if;
  select * into s from horsegpt.area_suggestions where id = p_id;
  if not found then raise exception 'HG_NOT_FOUND: suggestion' using errcode = '22023'; end if;
  if v_target is not null then
    select coalesce(a.same_as, t.id) into v_target from horsegpt.area_suggestions t left join horsegpt.suggestion_answers a on a.suggestion_id = t.id where t.id = p_same_as;
    if v_target is null or v_target = p_id then raise exception 'HG_BAD_VALUE: pick another suggestion' using errcode = '22023'; end if;
    update horsegpt.suggestion_answers set same_as = v_target where same_as = p_id;
  end if;
  select * into v_was from horsegpt.suggestion_answers where suggestion_id = p_id for update;
  insert into horsegpt.suggestion_answers (suggestion_id, status, answer, app_id, same_as, answered_by, updated_at)
  values (p_id, p_status, nullif(left(btrim(coalesce(p_answer, '')), 500), ''), nullif(btrim(coalesce(p_app, '')), ''), v_target, (select auth.uid()), now())
  on conflict (suggestion_id) do update set status = excluded.status, answer = excluded.answer, app_id = excluded.app_id, same_as = excluded.same_as, answered_by = excluded.answered_by, updated_at = now();
  perform horsegpt.audit_write('suggestion.' || case when v_target is null then p_status else 'joined' end, 'suggestion', p_id::text, to_jsonb(v_was),
    jsonb_build_object('status', p_status, 'answer', p_answer, 'app', p_app, 'same_as', v_target), p_reason);
  if p_status = 'shipped' and v_target is null and v_was.status is distinct from 'shipped' then
    for r in
      select x.user_id from (
        select o.author_id as user_id from horsegpt.area_suggestions o left join horsegpt.suggestion_answers a on a.suggestion_id = o.id where o.id = p_id or a.same_as = p_id
        union
        select v.voter_id from horsegpt.area_suggestion_votes v left join horsegpt.suggestion_answers a on a.suggestion_id = v.suggestion_id where v.value > 0 and (v.suggestion_id = p_id or a.same_as = p_id)) x
    loop
      if horsegpt.notify(r.user_id, 'comments', 'suggestion_built', 'It''s built: ' || left(s.body, 120), nullif(btrim(coalesce(p_answer, '')), ''), '/suggestions?show=shipped', null, 'suggestion', p_id) is not null then n := n + 1; end if;
    end loop;
  end if;
  return n;
end $$;

-- Other words people type for the same thing. The Help search and the AI chat both find an article by its title and these.
alter table horsegpt.help_articles add column if not exists search_words text not null default '' check (char_length(search_words) <= 300);

-- Help for anybody, signed in or not: published articles only.
create or replace function horsegpt.help_list()
returns table (slug text, title text, body text, area text, screen_path text, sort integer, updated_at timestamptz, search_words text)
language sql stable security definer set search_path = '' as $$
  select h.slug, h.title, h.body, h.area, h.screen_path, h.sort, h.updated_at, h.search_words from horsegpt.help_articles h where h.published order by h.sort, h.title limit 500;
$$;

create or replace function horsegpt.admin_help_save(p_id uuid, p_article jsonb, p_reason text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_id uuid := coalesce(p_id, gen_random_uuid()); v_was jsonb;
begin
  if not horsegpt.is_admin() then raise exception 'HG_ADMIN_ONLY' using errcode = '42501'; end if;
  if char_length(btrim(coalesce(p_reason, ''))) < horsegpt.audit_reason_min() then raise exception 'HG_REASON: write why' using errcode = '22023'; end if;
  select to_jsonb(h) - 'tsv' into v_was from horsegpt.help_articles h where h.id = v_id for update;
  if p_id is not null and v_was is null then raise exception 'HG_NOT_FOUND: article' using errcode = '22023'; end if;
  insert into horsegpt.help_articles (id, slug, title, body, area, screen_path, sort, published, search_words, updated_by)
  values (v_id, p_article ->> 'slug', btrim(p_article ->> 'title'), btrim(p_article ->> 'body'), p_article ->> 'area', nullif(btrim(coalesce(p_article ->> 'screen_path', '')), ''),
          coalesce((p_article ->> 'sort')::integer, 100), coalesce((p_article ->> 'published')::boolean, false), left(btrim(coalesce(p_article ->> 'search_words', '')), 300), (select auth.uid()))
  on conflict (id) do update set slug = excluded.slug, title = excluded.title, body = excluded.body, area = excluded.area, screen_path = excluded.screen_path,
    sort = excluded.sort, published = excluded.published, search_words = excluded.search_words, updated_by = excluded.updated_by, updated_at = now();
  perform horsegpt.audit_write('help.save', 'help_article', p_article ->> 'slug', v_was, p_article, p_reason);
  return v_id;
end $$;

revoke all on function horsegpt.suggestion_limit(), horsegpt.suggestion_board(text, text, boolean, integer), horsegpt.admin_suggestion_answer(uuid, text, text, text, uuid, text),
  horsegpt.help_list(), horsegpt.admin_help_save(uuid, jsonb, text) from public, anon, authenticated;
grant execute on function horsegpt.suggestion_board(text, text, boolean, integer), horsegpt.admin_suggestion_answer(uuid, text, text, text, uuid, text), horsegpt.admin_help_save(uuid, jsonb, text) to authenticated;
grant execute on function horsegpt.help_list() to anon, authenticated, service_role;

insert into core.node_sources
  (home_table, id_column, key_columns, entity_type, kind, kind_column, label_column, owner_column, owner_relation, private_links, on_demand, description)
values ('suggestion_answers', 'suggestion_id', '{suggestion_id}', 'document_artifact', 'suggestion_answer', null, null, null, 'belongs_to', true, true, 'What staff said about a suggestion, made a node when first looked up')
on conflict (home_table) do nothing;
create trigger suggestion_answers_node after delete on horsegpt.suggestion_answers for each row execute function core.sync_node_trigger();

insert into horsegpt.help_articles (slug, area, sort, published, screen_path, title, search_words, body) values
  ('join', 'getting_started', 10, true, null, 'How to join', 'invite link sign up account email password new', 'HorseGPT is invite only. A member makes a personal invite link for your email address and sends it to you by text or email.

Open the link and fill in your name, email and a password. Each link works once, only for the email it was made for, and expires after 30 days.

No invite yet? Ask someone you know who is a member to send you one.'),
  ('invite-broken', 'getting_started', 20, true, null, 'My invite link doesn''t work', 'expired used wrong email broken link invite', 'A link stops working when it was already used, after 30 days, or when the person who made it turned it off. It also only works for the email address it was made for.

Ask the person who invited you for a new link for your email address. If you think it should still work, email [support@horsegpt.com](mailto:support@horsegpt.com) with the address you used.'),
  ('sign-in', 'getting_started', 30, true, null, 'Sign in, or forgot your password', 'login password forgot reset email', 'Go to the [sign-in page](/sign-in) and use the email and password you joined with. Forgot your password? Open [Reset your password](/forgot-password), type the email on your account, and we''ll send a link to set a new one. We never ask for your old password.'),
  ('setup', 'getting_started', 40, true, '/account', 'Set up your profile', 'setup questions profile roles rider trainer breeder farm', 'After you join, HorseGPT asks a few short questions: what you do with horses, your events and associations, and your horses. Tap an answer or type your own. Every question can be skipped and changed later from **Your profile**.'),
  ('ask', 'getting_started', 50, true, '/chat', 'Ask a question', 'chat question answer source cite number limit', 'Open **Chat**, type your question and tap **Send**. Ask about a horse by its registered name for the best answer.

Facts from our records come with a small number. Tap it to see where the fact came from. If HorseGPT doesn''t know, it says so. For health questions, your vet or farrier has the final word.'),
  ('invite', 'getting_started', 60, true, '/invite', 'Invite someone', 'invite friend link share text email', 'Open **Invite**, type the email address of the person you want to invite and tap **Make invite link**. Send them the link by text or email. You can see when it was opened and when they joined.'),
  ('horse', 'horses', 70, true, '/horses', 'Look up a horse and its pedigree', 'horse pedigree sire dam search registered name', 'Open **Horses**, type the registered name (or the first few words of it) and search. Tap a horse to see its pedigree. Blank spots mean that ancestor isn''t in our records yet.'),
  ('add-horse', 'horses', 80, true, '/horses', 'Add your horse', 'add horse barn name breed farm page', 'Open **Horses** and add a horse, or open your farm page and tap **Add horse**. Type the registered or show name and anything you know: barn name, breed, sex, color, year foaled, sire and dam.'),
  ('make-page', 'horses', 85, true, '/profiles/new', 'Make a page for your farm, riding or event', 'make create new page farm ranch business barn rider trainer event profile', 'Open [Make a page](/profiles/new) and pick what kind of page it is. Type the name, and the town, state, disciplines, website and a few words about it if you like.

Choose who can see it, all HorseGPT members or only you, then tap **Make page**.'),
  ('uploads', 'horses', 90, true, '/uploads', 'Add papers, reports and photos', 'upload paper pdf photo video equistat results registration', 'In chat, tap **+** and pick papers, a PDF, photos or a video. HorseGPT reads them and asks you one question at a time before saving anything.

Nothing is saved until you answer. Addresses and phone numbers on papers are hidden. Your uploads are private to you.'),
  ('pedigree-wrong', 'horses', 100, true, '/horses', 'Something about a horse is wrong', 'wrong pedigree mistake fix correct result', 'Tell us from the horse''s page with **Report**, or [contact support](/support/new?topic=horses) with the registered name and what looks wrong. A photo of the papers helps. Until we check, the official breed registry has the final word.'),
  ('plans', 'plans', 110, true, '/plans', 'Plans and billing', 'plan price pay card cancel receipt billing free', 'Everyone starts on Free. When paid plans open, you''ll manage your card and receipts from **Plans**, and you can cancel there at any time. Nothing is charged before you choose a plan.'),
  ('data', 'plans', 120, true, '/support/data', 'Download or delete your data', 'delete account data export download privacy remove', 'Signed in, open **Help and support**, then **Your data**. You can download your data right away, ask for a full copy, fix something, hide a name, or ask us to delete your account.

We finish every request within 30 days. You can also email [support@horsegpt.com](mailto:support@horsegpt.com). See the [privacy page](/legal/privacy).'),
  ('report', 'safety', 130, true, '/safety', 'Report something', 'report fake spam harassment abuse welfare wrong', 'Open the page, horse or member and tap **Report**. Pick a reason, add a note if you like, and send. A person reviews every report.

See what happened to your reports in **Help and support**, then **Reports and blocks**. If anyone is in danger, call 911 first.'),
  ('block', 'safety', 140, true, '/safety', 'Block someone', 'block unblock hide member', 'Open their member page and tap **Block**. You won''t see their pages or horses, and they aren''t told. Unblock any time from **Reports and blocks**.'),
  ('young-riders', 'safety', 150, true, '/parent', 'Young riders', 'kid kids child children son daughter young rider page parent minor youth', 'Riders of every age use HorseGPT. Rider pages for young riders show initials only, never a full name. Parents can [contact support](/support/new?topic=account) about their child''s account at any time.'),
  ('install', 'phone', 160, true, null, 'Put HorseGPT on your phone', 'install app home screen iphone android', '**iPhone (Safari):** open HorseGPT, tap the Share button, then tap **Add to Home Screen**.

**Android (Chrome):** open HorseGPT, tap the menu (three dots), then tap **Install app** or **Add to Home screen**.

[Step-by-step install guide](/help/install)'),
  ('offline', 'phone', 170, true, null, 'No signal', 'offline signal internet barn', 'With no signal, pages you opened recently still open: your horses and their records, Today, recent chats, the tools and roadside help. Other pages show a plain "No signal" page until you''re back online. A message you were writing to support is kept on your phone until it sends.')
-- After an undo the articles are still there without their search words; words staff changed since stay as they are.
on conflict (slug) do update set search_words = excluded.search_words where help_articles.search_words = '';
