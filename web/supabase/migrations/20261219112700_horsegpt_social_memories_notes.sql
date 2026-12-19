-- Corral W43 (Phase 3 Track A), S27: memories, context notes, my activity, saves and collections, AI labels, bells,
-- quiet hours.
--   memories (my posts from this day in past years) and my_friend_anniversaries; context_notes + note_ratings (members
--   add context to public posts; a note shows when raters on both sides, people close to the poster and people who are
--   not, rate it helpful at social_note_helpful_threshold percent or more with social_note_min_raters on each side;
--   admins (Trust) can remove a note); activity_log (my posts, reactions and comments) and activity_time (minutes
--   used per day); break_prefs (member-set break and daily reminders, off by default); saves, collections,
--   collection_items, collection_members (shared collections); ai_labels ("Made with AI", set by the author);
--   notify_bells (every post from a person goes to my notifications) and quiet_hours (kept here; the mail and push
--   senders honor them at join-up). Admin switches for memories, context notes and each AI helper.
-- Additive only. Undo: supabase/undo/UNDO_20261219112700_*.sql.

insert into horsegpt.system_settings (key, value, is_public, owner_only, description, value_kind, min_value, max_value, label, category, unit) values
  ('social_note_helpful_threshold', '60'::jsonb, false, false, 'Context notes: share of helpful ratings needed on each side before a note shows.', 'integer', 0, 100, 'Context notes: helpful share', 'Social', 'percent'),
  ('social_note_min_raters', '2'::jsonb, false, false, 'Context notes: raters needed on each side before a note can show.', 'integer', 1, 100, 'Context notes: raters per side', 'Social', 'raters')
on conflict (key) do nothing;
insert into horsegpt.feature_flags (key, enabled, touches_money, description) values
  ('social_memories', true, false, 'On this day and anniversaries. Off: hidden.'),
  ('social_context_notes', true, false, 'Context notes on public posts. Off: hidden and new notes refused.'),
  ('social_ai_captions', true, false, 'AI caption ideas in the composer. Off: hidden.'),
  ('social_ai_translate', true, false, 'AI translation of posts and videos. Off: hidden.'),
  ('social_ai_alt_text', true, false, 'AI photo descriptions. Off: hidden.'),
  ('social_ai_labels', true, false, 'Made with AI labels. Off: labels hidden and new ones refused.'),
  ('social_ai_answers', true, false, 'AI answers in search from public posts. Off: hidden.'),
  ('social_ai_comment_summary', true, false, 'AI summary of long comment threads. Off: hidden.')
on conflict (key) do nothing;

-- Memories.
create view horsegpt.memories with (security_invoker = true) as
  select p.id, p.body, p.created_at, (extract(year from now()) - extract(year from p.created_at))::int as years_ago
  from horsegpt.posts p
  where horsegpt.social_flag('social_memories') and p.author = (select auth.uid()) and p.status = 'live' and p.deleted_at is null
    and to_char(p.created_at, 'MM-DD') = to_char(now(), 'MM-DD') and extract(year from p.created_at) < extract(year from now());
grant select on horsegpt.memories to authenticated;
create function horsegpt.my_friend_anniversaries() returns table (friend uuid, years integer)
  language sql stable security definer set search_path = '' as $$
  select case when f.requester = (select auth.uid()) then f.addressee else f.requester end,
         (extract(year from now()) - extract(year from f.accepted_at))::int
  from horsegpt.friendships f
  where horsegpt.social_flag('social_memories') and f.status = 'accepted' and (select auth.uid()) in (f.requester, f.addressee)
    and to_char(f.accepted_at, 'MM-DD') = to_char(now(), 'MM-DD') and extract(year from f.accepted_at) < extract(year from now());
$$;
alter function horsegpt.my_friend_anniversaries() owner to postgres;
grant execute on function horsegpt.my_friend_anniversaries() to authenticated;

-- Context notes.
create table horsegpt.context_notes (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references horsegpt.posts (id) on delete cascade,
  author uuid not null default auth.uid() references auth.users (id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 1000),
  source_url text check (source_url is null or (char_length(source_url) <= 2048 and source_url ~ '^https://[^ ]+$')),
  removed_at timestamptz,
  removed_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (post_id, author)
);
create table horsegpt.note_ratings (
  note_id uuid not null references horsegpt.context_notes (id) on delete cascade,
  rater uuid not null default auth.uid() references auth.users (id) on delete cascade,
  helpful boolean not null,
  side text not null default 'other' check (side in ('close', 'other')),
  rated_at timestamptz not null default now(),
  primary key (note_id, rater)
);
create function horsegpt.note_shown(p_note uuid) returns boolean
  language sql stable security definer set search_path = '' as $$
  with r as (select side, count(*) as n, count(*) filter (where helpful) as yes from horsegpt.note_ratings where note_id = p_note group by side),
       t as (select coalesce(horsegpt.social_setting_int('social_note_helpful_threshold'), 0) as pct,
                    coalesce(horsegpt.social_setting_int('social_note_min_raters'), 1) as least_n)
  select horsegpt.social_flag('social_context_notes')
     and not exists (select 1 from horsegpt.context_notes n where n.id = p_note and n.removed_at is not null)
     and (select count(*) from r, t where r.n >= t.least_n and r.yes * 100 >= t.pct * r.n) = 2;
$$;
alter function horsegpt.note_shown(uuid) owner to postgres;
grant execute on function horsegpt.note_shown(uuid) to authenticated;
create function horsegpt.context_note_rule() returns trigger
  language plpgsql security definer set search_path = '' as $$
declare a uuid;
begin
  if not horsegpt.social_flag('social_context_notes') then raise exception 'HG_OFF: context notes are switched off' using errcode = '22023'; end if;
  if tg_table_name = 'context_notes' then
    select p.author into a from horsegpt.posts p where p.id = new.post_id and p.audience = 'everyone' and not p.members_only and p.status = 'live';
    if a is null or not horsegpt.can_see_post(new.post_id) then raise exception 'HG_NOT_PUBLIC: notes go on public posts' using errcode = '22023'; end if;
    if a = new.author then raise exception 'HG_OWN_POST: you cannot add a note to your own post' using errcode = '22023'; end if;
  else
    select p.author into a from horsegpt.context_notes n join horsegpt.posts p on p.id = n.post_id where n.id = new.note_id;
    if exists (select 1 from horsegpt.context_notes n where n.id = new.note_id and n.author = new.rater) then
      raise exception 'HG_OWN_NOTE: you cannot rate your own note' using errcode = '22023';
    end if;
    new.side := case when a = new.rater or horsegpt.follows_member(new.rater, a) or horsegpt.are_friends(new.rater, a) then 'close' else 'other' end;
  end if;
  return new;
end $$;
alter function horsegpt.context_note_rule() owner to postgres;
create trigger context_notes_rule before insert on horsegpt.context_notes for each row execute function horsegpt.context_note_rule();
create trigger note_ratings_rule before insert or update on horsegpt.note_ratings for each row execute function horsegpt.context_note_rule();
-- Notes that show, for a page of posts.
create function horsegpt.post_context_notes(p_posts uuid[]) returns table (post_id uuid, note_id uuid, body text, source_url text)
  language sql stable security definer set search_path = '' as $$
  select n.post_id, n.id, n.body, n.source_url from horsegpt.context_notes n
  where n.post_id = any (p_posts) and horsegpt.can_see_post(n.post_id) and horsegpt.note_shown(n.id);
$$;
alter function horsegpt.post_context_notes(uuid[]) owner to postgres;
grant execute on function horsegpt.post_context_notes(uuid[]) to authenticated;

-- My activity and time.
create view horsegpt.activity_log with (security_invoker = true) as
  select 'post'::text as kind, p.id as ref_id, p.id as post_id, p.created_at as at from horsegpt.posts p where p.author = (select auth.uid())
  union all
  select 'reaction', r.post_id, r.post_id, r.created_at from horsegpt.post_reactions r where r.user_id = (select auth.uid())
  union all
  select 'comment', c.id, c.post_id, c.created_at from horsegpt.post_comments c where c.author = (select auth.uid());
grant select on horsegpt.activity_log to authenticated;
create table horsegpt.activity_time (
  member uuid not null default auth.uid() references auth.users (id) on delete cascade,
  day date not null default current_date,
  minutes integer not null default 0 check (minutes >= 0),
  last_at timestamptz not null default now(),
  primary key (member, day)
);
-- One tick per minute while the app is open; extra ticks inside the same minute don't count.
create function horsegpt.activity_tick() returns integer
  language sql security definer set search_path = '' as $$
  insert into horsegpt.activity_time (member) values ((select auth.uid()))
  on conflict (member, day) do update set minutes = horsegpt.activity_time.minutes + case when now() - horsegpt.activity_time.last_at >= interval '50 seconds' then 1 else 0 end,
    last_at = case when now() - horsegpt.activity_time.last_at >= interval '50 seconds' then now() else horsegpt.activity_time.last_at end
  returning minutes;
$$;
alter function horsegpt.activity_tick() owner to postgres;
grant execute on function horsegpt.activity_tick() to authenticated;
create table horsegpt.break_prefs (
  member uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  break_after_minutes integer check (break_after_minutes is null or break_after_minutes > 0),
  daily_minutes integer check (daily_minutes is null or daily_minutes > 0),
  updated_at timestamptz not null default now()
);

-- Saves and collections.
create table horsegpt.saves (
  member uuid not null default auth.uid() references auth.users (id) on delete cascade,
  post_id uuid not null references horsegpt.posts (id) on delete cascade,
  saved_at timestamptz not null default now(),
  primary key (member, post_id)
);
create table horsegpt.collections (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 60),
  created_at timestamptz not null default now()
);
create table horsegpt.collection_members (
  collection_id uuid not null references horsegpt.collections (id) on delete cascade,
  member uuid not null references auth.users (id) on delete cascade,
  added_at timestamptz not null default now(),
  primary key (collection_id, member)
);
create table horsegpt.collection_items (
  collection_id uuid not null references horsegpt.collections (id) on delete cascade,
  post_id uuid not null references horsegpt.posts (id) on delete cascade,
  added_by uuid not null default auth.uid() references auth.users (id) on delete cascade,
  added_at timestamptz not null default now(),
  primary key (collection_id, post_id)
);
create function horsegpt.collection_in(p_collection uuid) returns boolean
  language sql stable security definer set search_path = '' as $$
  select exists (select 1 from horsegpt.collections c where c.id = p_collection and c.owner = (select auth.uid()))
      or exists (select 1 from horsegpt.collection_members m where m.collection_id = p_collection and m.member = (select auth.uid()));
$$;
alter function horsegpt.collection_in(uuid) owner to postgres;
grant execute on function horsegpt.collection_in(uuid) to authenticated;
create function horsegpt.collection_owner_is_me(p_collection uuid) returns boolean
  language sql stable security definer set search_path = '' as $$
  select exists (select 1 from horsegpt.collections c where c.id = p_collection and c.owner = (select auth.uid()));
$$;
alter function horsegpt.collection_owner_is_me(uuid) owner to postgres;
grant execute on function horsegpt.collection_owner_is_me(uuid) to authenticated;

-- AI labels, bells, quiet hours.
create table horsegpt.ai_labels (
  post_id uuid primary key references horsegpt.posts (id) on delete cascade,
  label text not null default 'made_with_ai' check (label in ('made_with_ai', 'ai_edited')),
  set_at timestamptz not null default now()
);
create table horsegpt.notify_bells (
  member uuid not null default auth.uid() references auth.users (id) on delete cascade,
  target uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (member, target),
  check (member <> target)
);
create index notify_bells_target_idx on horsegpt.notify_bells (target);
create table horsegpt.quiet_hours (
  member uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  starts time not null,
  ends time not null,
  time_zone text not null check (char_length(time_zone) between 3 and 60),
  updated_at timestamptz not null default now()
);
create function horsegpt.ai_label_rule() returns trigger
  language plpgsql security definer set search_path = '' as $$
begin
  if not horsegpt.social_flag('social_ai_labels') then raise exception 'HG_OFF: AI labels are switched off' using errcode = '22023'; end if;
  return new;
end $$;
alter function horsegpt.ai_label_rule() owner to postgres;
create trigger ai_labels_rule before insert or update on horsegpt.ai_labels for each row execute function horsegpt.ai_label_rule();
-- A new live post rings the bell for people who turned it on and can see it.
create function horsegpt.posts_ring_bells() returns trigger
  language plpgsql security definer set search_path = '' as $$
declare b record;
begin
  if new.status <> 'live' or new.friends_only or new.share_list is not null or new.fans_only or new.audience not in ('everyone', 'followers') then return new; end if;
  for b in select nb.member from horsegpt.notify_bells nb where nb.target = new.author loop
    if new.audience = 'everyone' or horsegpt.follows_member(b.member, new.author) then
      perform horsegpt.notify(b.member, 'follows', 'bell_post', 'New post from someone you follow closely', left(new.body, 200), '/feed/' || new.id, new.author, 'post', new.id);
    end if;
  end loop;
  return new;
end $$;
alter function horsegpt.posts_ring_bells() owner to postgres;
create trigger posts_ring_bells after insert on horsegpt.posts for each row execute function horsegpt.posts_ring_bells();

-- Access.
alter table horsegpt.context_notes enable row level security;
alter table horsegpt.note_ratings enable row level security;
alter table horsegpt.activity_time enable row level security;
alter table horsegpt.break_prefs enable row level security;
alter table horsegpt.saves enable row level security;
alter table horsegpt.collections enable row level security;
alter table horsegpt.collection_members enable row level security;
alter table horsegpt.collection_items enable row level security;
alter table horsegpt.ai_labels enable row level security;
alter table horsegpt.notify_bells enable row level security;
alter table horsegpt.quiet_hours enable row level security;
create policy context_notes_read on horsegpt.context_notes for select to authenticated
  using (horsegpt.social_flag('social_context_notes') and horsegpt.can_see_post(post_id) and (removed_at is null or author = (select auth.uid()) or horsegpt.is_admin()));
create policy context_notes_add on horsegpt.context_notes for insert to authenticated with check (author = (select auth.uid()) and removed_at is null);
create policy context_notes_admin on horsegpt.context_notes for update to authenticated using (horsegpt.is_admin()) with check (horsegpt.is_admin());
create policy context_notes_delete on horsegpt.context_notes for delete to authenticated using (author = (select auth.uid()));
create policy note_ratings_own on horsegpt.note_ratings for all to authenticated using (rater = (select auth.uid())) with check (rater = (select auth.uid()));
create policy activity_time_own on horsegpt.activity_time for select to authenticated using (member = (select auth.uid()));
create policy break_prefs_own on horsegpt.break_prefs for all to authenticated using (member = (select auth.uid())) with check (member = (select auth.uid()));
create policy saves_own on horsegpt.saves for all to authenticated using (member = (select auth.uid())) with check (member = (select auth.uid()));
create policy collections_read on horsegpt.collections for select to authenticated using (horsegpt.collection_in(id));
create policy collections_own on horsegpt.collections for all to authenticated using (owner = (select auth.uid())) with check (owner = (select auth.uid()));
create policy collection_members_read on horsegpt.collection_members for select to authenticated using (horsegpt.collection_in(collection_id));
create policy collection_members_owner on horsegpt.collection_members for all to authenticated
  using (horsegpt.collection_owner_is_me(collection_id) or member = (select auth.uid())) with check (horsegpt.collection_owner_is_me(collection_id));
create policy collection_items_read on horsegpt.collection_items for select to authenticated using (horsegpt.collection_in(collection_id) and horsegpt.can_see_post(post_id));
create policy collection_items_add on horsegpt.collection_items for insert to authenticated
  with check (added_by = (select auth.uid()) and horsegpt.collection_in(collection_id) and horsegpt.can_see_post(post_id));
create policy collection_items_remove on horsegpt.collection_items for delete to authenticated
  using (added_by = (select auth.uid()) or horsegpt.collection_owner_is_me(collection_id));
create policy ai_labels_read on horsegpt.ai_labels for select to authenticated using (horsegpt.can_see_post(post_id));
create policy ai_labels_write on horsegpt.ai_labels for all to authenticated
  using (exists (select 1 from horsegpt.posts p where p.id = post_id and p.author = (select auth.uid())))
  with check (exists (select 1 from horsegpt.posts p where p.id = post_id and p.author = (select auth.uid())));
create policy notify_bells_own on horsegpt.notify_bells for all to authenticated using (member = (select auth.uid())) with check (member = (select auth.uid()));
create policy quiet_hours_own on horsegpt.quiet_hours for all to authenticated using (member = (select auth.uid())) with check (member = (select auth.uid()));
grant select, insert, delete on horsegpt.context_notes, horsegpt.saves, horsegpt.collection_items, horsegpt.notify_bells to authenticated;
grant update (removed_at, removed_by) on horsegpt.context_notes to authenticated;
grant select, insert, update, delete on horsegpt.note_ratings, horsegpt.break_prefs, horsegpt.collections, horsegpt.collection_members,
  horsegpt.ai_labels, horsegpt.quiet_hours to authenticated;
grant select on horsegpt.activity_time to authenticated;
