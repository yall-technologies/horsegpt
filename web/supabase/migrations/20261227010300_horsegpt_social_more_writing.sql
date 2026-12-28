-- Everything a member does with what the social feed adds. Each limit comes from Admin settings, and each function checks who is asking.
-- Undo: supabase/undo/UNDO_20261227010300_horsegpt_social_more_writing.sql

-- A post's file sits in the folder that post's files belong in.
create or replace function horsegpt.post_file_home(p_post uuid, p_page uuid, p_path text)
returns boolean language sql stable security definer set search_path = '' as $$
  select p_path is null or (starts_with(p_path, horsegpt.post_home(p_post, p_page) || '/') and p_path not like '%..%');
$$;

-- What a post carries, checked piece by piece. Nothing sent means nothing kept, so an edit sends all of it again.
create or replace function horsegpt.post_extras_put(p_post uuid, x jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_me uuid := (select auth.uid()); p horsegpt.posts%rowtype; g horsegpt.groups%rowtype; l jsonb := x -> 'live'; v_with uuid;
  v_media text[] := array(select jsonb_array_elements_text(coalesce(x -> 'more_media', '[]'))); v_sound uuid := (x ->> 'sound_of')::uuid; v_beside uuid := (x ->> 'beside')::uuid;
  v_clip jsonb := case when jsonb_typeof(x -> 'clip') = 'object' then x -> 'clip' end; v_page uuid;
begin
  select * into p from horsegpt.posts o where o.id = p_post and o.author = v_me;
  v_page := case when p.state in ('live', 'waiting') then p.as_profile else (x ->> 'page')::uuid end;
  if p.id is null then raise exception 'HG_NOT_YOURS' using errcode = '42501'; end if;
  select * into g from horsegpt.groups o where o.id = p.group_id;
  if cardinality(v_media) + (x ->> 'photos')::int > horsegpt.setting_int('post_photos_max', 30) then raise exception 'HG_TOO_MANY_FILES' using errcode = '22023'; end if;
  if g.block_links and not horsegpt.group_admin(g.id) and x::text ~* '(https?://|www\.)' then raise exception 'HG_NO_LINKS' using errcode = '22023'; end if;
  if coalesce((x ->> 'anonymous')::boolean, false) and not (g.id is not null and g.allow_anonymous and horsegpt.flag_on('social_anonymous')) then raise exception 'HG_NO_NAMELESS' using errcode = '22023'; end if;
  if coalesce((x ->> 'members_only')::boolean, false) and (p.group_id is not null or p.kind = 'post' and coalesce(x ->> 'audience', p.circle, p.audience) not in ('everyone', 'followers')
     or not exists (select 1 from horsegpt.learn_creator_plans c where c.creator_id = coalesce((select pr.owner_id from horsegpt.profiles pr where pr.id = v_page), v_me) and c.active)
     or not horsegpt.flag_on('social_memberships') and not exists (select 1 from horsegpt.post_extras o where o.post_id = p_post and o.members_only)) then raise exception 'HG_NO_PLAN' using errcode = '22023'; end if;
  if x ->> 'topic' is not null and not (x ->> 'topic' = any (coalesce(g.topics, '{}'))) then raise exception 'HG_NOT_FOUND' using errcode = '22023'; end if;
  if greatest(jsonb_array_length(coalesce(v_clip -> 'chapters', '[]')), jsonb_array_length(coalesce(v_clip -> 'words', '[]'))) > horsegpt.setting_int('post_clip_marks_max', 30) then
    raise exception 'HG_RATE_LIMIT: % at most', horsegpt.setting_int('post_clip_marks_max', 30) using errcode = '54000';
  end if;
  -- Another member's sound or video can be used when everybody may see it and they left that on.
  if exists (select 1 from unnest(array[v_sound, v_beside]) u(id) left join horsegpt.posts o on o.id = u.id left join horsegpt.post_extras ox on ox.post_id = o.id
     where u.id is not null and (o.id is null or not horsegpt.post_open(o) or (o.author <> v_me and (coalesce(o.circle, o.audience) <> 'everyone' or coalesce(ox.no_remix, false) or coalesce(ox.members_only, false))))) then
    raise exception 'HG_NO_REMIX' using errcode = '22023';
  end if;
  -- A post without a name lends nothing and borrows only what everybody sees: either would lead back to its writer.
  if exists (select 1 from horsegpt.posts o where o.id in (v_sound, v_beside) and (horsegpt.post_nameless(o.id) or (coalesce((x ->> 'anonymous')::boolean, false) and coalesce(o.circle, o.audience) <> 'everyone'))) then
    raise exception 'HG_NO_REMIX' using errcode = '22023';
  end if;
  if x ->> 'listing' is not null and not horsegpt.can_view_listing((x ->> 'listing')::uuid) then raise exception 'HG_NOT_FOUND' using errcode = '22023'; end if;
  if x ->> 'paid_with_page' is not null and not horsegpt.social_page_visible((x ->> 'paid_with_page')::uuid) then raise exception 'HG_NOT_FOUND' using errcode = '22023'; end if;
  insert into horsegpt.post_extras as e (post_id, members_only, anonymous, made_with_ai, no_remix, recommends, topic, tone, more_media, more_alts, captions, file_path, file_kind, file_name, file_seconds,
    clip, sound_path, sound_of, beside, beside_how, listing_id, paid_with, paid_with_page, sticker, lat, lng)
  values (p_post, coalesce((x ->> 'members_only')::boolean, false), coalesce((x ->> 'anonymous')::boolean, false), coalesce((x ->> 'made_with_ai')::boolean, false), coalesce((x ->> 'no_remix')::boolean, false),
    coalesce((x ->> 'recommends')::boolean, false), x ->> 'topic', x ->> 'tone', v_media, array(select left(jsonb_array_elements_text(coalesce(x -> 'more_alts', '[]')), 300)),
    array(select left(jsonb_array_elements_text(coalesce(x -> 'captions', '[]')), 200)), x -> 'file' ->> 'path', x -> 'file' ->> 'kind', left(x -> 'file' ->> 'name', 120), (x -> 'file' ->> 'seconds')::int,
    v_clip, x ->> 'sound_path', v_sound, v_beside, case when v_beside is not null then coalesce(x ->> 'beside_how', 'side') end, (x ->> 'listing')::uuid,
    nullif(left(btrim(coalesce(x ->> 'paid_with', '')), 80), ''), (x ->> 'paid_with_page')::uuid, case when jsonb_typeof(x -> 'sticker') = 'object' then x -> 'sticker' end, (x ->> 'lat')::double precision, (x ->> 'lng')::double precision)
  on conflict (post_id) do update set members_only = excluded.members_only, anonymous = excluded.anonymous or (e.anonymous and p.state in ('live', 'waiting')), made_with_ai = excluded.made_with_ai, no_remix = excluded.no_remix, recommends = excluded.recommends,
    topic = excluded.topic, tone = excluded.tone, more_media = excluded.more_media, more_alts = excluded.more_alts, captions = excluded.captions, file_path = excluded.file_path, file_kind = excluded.file_kind,
    file_name = excluded.file_name, file_seconds = excluded.file_seconds, clip = excluded.clip, sound_path = excluded.sound_path, sound_of = excluded.sound_of, beside = excluded.beside, beside_how = excluded.beside_how,
    listing_id = excluded.listing_id, paid_with = excluded.paid_with, paid_with_page = excluded.paid_with_page, sticker = excluded.sticker, lat = excluded.lat, lng = excluded.lng;
  -- It may have had a name before: its writer's shows, the people it was written with and older notices let go of it.
  if horsegpt.post_nameless(p_post) then
    delete from horsegpt.post_set_items i using horsegpt.post_sets s where s.id = i.set_id and i.post_id = p_post and s.kind <> 'folder';
    delete from horsegpt.post_people w where w.post_id = p_post and w.part = 'coauthor';
    update horsegpt.notifications n set actor = null, title = replace(replace(n.title, coalesce(horsegpt.display_name(v_me), 'A group member'), 'A group member'), coalesce(horsegpt.safe_name(v_me), 'A group member'), 'A group member') where n.ref_kind = 'post' and n.ref_id = p_post and n.actor = v_me;
  end if;
  -- Looked at after it is kept: a post without a name keeps its files with its group.
  if exists (select 1 from unnest(v_media || (x -> 'file' ->> 'path') || (x ->> 'sound_path')) m where not horsegpt.post_file_home(p_post, v_page, m)) then raise exception 'HG_NOT_YOURS' using errcode = '42501'; end if;
  if jsonb_typeof(l) = 'object' then
    if not horsegpt.flag_on('social_live') or p.kind <> 'post' then raise exception 'HG_CLOSED' using errcode = '22023'; end if;
    -- Without a birthday on file, only a member known to be 18 passes an age above the youngest there is.
    if horsegpt.setting_int('live_min_age', 13) > 13 and exists (select 1 from horsegpt.accounts a where a.user_id = v_me and a.adult_on is null and (a.is_18_plus is not true or horsegpt.setting_int('live_min_age', 13) > 18)) then
      raise exception 'HG_LIVE_BIRTHDAY' using errcode = '42501';
    end if;
    if exists (select 1 from horsegpt.accounts a where a.user_id = v_me and a.adult_on is not null and a.adult_on - interval '18 years' > current_date - interval '1 year' * horsegpt.setting_int('live_min_age', 13)) then raise exception 'HG_LIVE_AGE' using errcode = '42501'; end if;
    if (select count(*) from horsegpt.follows f where f.target_kind = 'member' and f.target_id = v_me) < horsegpt.setting_int('live_min_followers', 0) then
      raise exception 'HG_LIVE_FOLLOWERS' using errcode = '42501';
    end if;
    insert into horsegpt.post_lives as o (post_id, kind, link, questions, starts_at) values (p_post, coalesce(l ->> 'kind', 'video'), nullif(l ->> 'link', ''), coalesce((l ->> 'questions')::boolean, false), coalesce((l ->> 'starts_at')::timestamptz, now()))
    on conflict (post_id) do update set link = excluded.link, questions = excluded.questions, starts_at = case when o.state = 'soon' then excluded.starts_at else o.starts_at end;
    insert into horsegpt.post_people (post_id, user_id, part, said) values (p_post, v_me, 'host', 'yes') on conflict do nothing;
  end if;
  -- People it was written with are asked first; the post shows on their page once they say yes.
  if p.group_id is null and not coalesce((x ->> 'anonymous')::boolean, false) then
    for v_with in select u.id::uuid from jsonb_array_elements_text(coalesce(x -> 'with', '[]')) u(id) limit 10 loop
      if v_with <> v_me and horsegpt.account_active(v_with) and not horsegpt.blocked_either(v_with) and (horsegpt.follows_member(v_me, v_with) or horsegpt.follows_member(v_with, v_me)) then
        insert into horsegpt.post_people (post_id, user_id, part) values (p_post, v_with, 'coauthor') on conflict do nothing;
      end if;
    end loop;
  end if;
end $$;

-- Asks the people a post was written with, once each, when it is up: right away, on its day, or when it comes back.
create or replace function horsegpt.post_ask_with(p_post uuid)
returns void language sql security definer set search_path = '' as $$
  select horsegpt.post_tell(p, w.user_id, 'mentions', 'coauthor_asked', horsegpt.post_by(p) || ' says you made a post together', null)
    from horsegpt.posts p join horsegpt.post_people w on w.post_id = p.id
   where p.id = p_post and p.state = 'live' and w.part = 'coauthor' and w.said = 'asked'
     and not exists (select 1 from horsegpt.notifications n where n.user_id = w.user_id and n.kind = 'coauthor_asked' and n.ref_id = p.id);
$$;
create or replace function horsegpt.posts_went_up()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform horsegpt.post_ask_with(new.id);
  return null;
end $$;
create trigger posts_went_up after update of state on horsegpt.posts for each row when (new.state = 'live' and old.state is distinct from 'live') execute function horsegpt.posts_went_up();

-- What a live shows its readers, to the minute: a change to any of it is a change to the post.
create or replace function horsegpt.live_shown(p_post uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_array(l.kind, l.link, l.questions, date_trunc('minute', l.starts_at)) from horsegpt.post_lives l where l.post_id = p_post;
$$;
-- Saves a post and what it carries in one step. It is a draft until both are in, so nobody sees half of it.
create or replace function horsegpt.post_write_more(p jsonb)
returns text language plpgsql security definer set search_path = '' as $$
declare v_id uuid := (p ->> 'id')::uuid; v_state text; o horsegpt.posts%rowtype; g horsegpt.groups%rowtype; v_was horsegpt.post_extras%rowtype; v_now horsegpt.post_extras%rowtype; v_live_was jsonb; v_live_now jsonb;
begin
  if v_id is null then raise exception 'HG_NOT_FOUND' using errcode = '22023'; end if;
  select * into v_was from horsegpt.post_extras x where x.post_id = v_id;
  v_live_was := horsegpt.live_shown(v_id);
  -- Its files are looked at once the post says whose folder they belong in.
  if not exists (select 1 from horsegpt.posts x where x.id = v_id) then perform horsegpt.post_write(p || '{"state": "draft", "body": "-", "media": [], "alts": []}'::jsonb); end if;
  if jsonb_typeof(p -> 'extras') = 'object' then perform horsegpt.post_extras_put(v_id, (p -> 'extras') || jsonb_build_object('audience', p ->> 'audience', 'page', p ->> 'page', 'photos', jsonb_array_length(coalesce(p -> 'media', '[]')))); end if;
  select * into v_now from horsegpt.post_extras x where x.post_id = v_id;
  v_live_now := horsegpt.live_shown(v_id);
  v_state := horsegpt.post_write(p);
  if v_was.members_only then update horsegpt.post_edits e set members_only = true where e.post_id = v_id; end if;
  select * into o from horsegpt.posts x where x.id = v_id;
  select * into g from horsegpt.groups x where x.id = o.group_id;
  if v_state = 'live' and g.approve_posts and not horsegpt.group_admin(g.id) and (v_was is distinct from v_now or v_live_was is distinct from v_live_now) then
    -- What a post carries is looked at like its words.
    v_state := 'waiting';
    perform horsegpt.post_place(v_id, v_state);
    perform horsegpt.post_ask_group(v_id);
  end if;
  if v_state = 'live' then perform horsegpt.post_ask_with(v_id); end if;
  return v_state;
end $$;

-- Guests talk, and helpers write, in front of each other, so the rule for private messages between an adult and somebody under 18 holds for every two people on a live.
create or replace function horsegpt.live_ages_ok(p_post uuid, p_user uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select not exists (select 1 from (select p.author as id from horsegpt.posts p where p.id = p_post
      union select w.user_id from horsegpt.post_people w where w.post_id = p_post and w.part in ('speaker', 'moderator') and w.said <> 'no') o
    where o.id <> p_user and horsegpt.youth_message_rule(o.id, p_user) <> 'ok');
$$;
-- A part in a post: yes or no to writing it together, talking on a live, keeping its chat in order, or a reminder. The host asks; the person answers.
create or replace function horsegpt.post_part(p_post uuid, p_what text, p_user uuid default null)
returns void language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); p horsegpt.posts%rowtype; v_boss boolean; v_was text; v_title text;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  select * into p from horsegpt.posts o where o.id = p_post and o.state = 'live';
  if p.id is null or not horsegpt.post_open(p) then raise exception 'HG_NOT_FOUND' using errcode = '22023'; end if;
  v_boss := p.author = v_me;
  if p_what = 'remind' then
    if not exists (select 1 from horsegpt.post_lives l where l.post_id = p_post and horsegpt.live_state(l) = 'soon') then raise exception 'HG_CLOSED' using errcode = '22023'; end if;
    insert into horsegpt.post_people (post_id, user_id, part, said) values (p_post, v_me, 'remind', 'yes') on conflict do nothing;
  elsif p_what = 'unremind' then delete from horsegpt.post_people w where w.post_id = p_post and w.user_id = v_me and w.part = 'remind';
  elsif p_what in ('ask_speaker', 'ask_moderator') and v_boss then
    if p_user = v_me or not exists (select 1 from horsegpt.post_lives l where l.post_id = p_post and horsegpt.live_state(l) <> 'ended') or not horsegpt.account_active(p_user) or horsegpt.blocked_either(p_user) then raise exception 'HG_NOT_FOUND' using errcode = '22023'; end if;
    if not horsegpt.live_ages_ok(p_post, p_user) then raise exception 'HG_GUEST_AGE' using errcode = '42501'; end if;
    if p_what = 'ask_speaker' and (select count(*) from horsegpt.post_people w where w.post_id = p_post and w.part = 'speaker' and w.said <> 'no') >= horsegpt.setting_int('live_speakers_max', 8) then
      raise exception 'HG_RATE_LIMIT: % at most', horsegpt.setting_int('live_speakers_max', 8) using errcode = '54000';
    end if;
    select w.said into v_was from horsegpt.post_people w where w.post_id = p_post and w.user_id = p_user and w.part = replace(p_what, 'ask_', '');
    insert into horsegpt.post_people (post_id, user_id, part, said) values (p_post, p_user, replace(p_what, 'ask_', ''),
      -- A guest who already said yes to talking helps with the chat too, without being asked a second time.
      case when p_what = 'ask_moderator' and exists (select 1 from horsegpt.post_people w where w.post_id = p_post and w.user_id = p_user and w.part = 'speaker' and w.said = 'yes') then 'yes' else 'asked' end) on conflict (post_id, user_id, part) do update set said = case when post_people.said = 'no' then 'asked' else post_people.said end;
    -- They hear once. Asking again while they think about it, or taking them off and asking anew, tells them nothing; asking again after a no does.
    v_title := case when p_what = 'ask_speaker' then ' asked you to talk on a live' else ' asked you to help with the chat of a live' end;
    if v_was = 'no' or (v_was is null and not exists (select 1 from horsegpt.notifications n where n.user_id = p_user and n.kind = 'live_asked' and n.ref_id = p_post and right(n.title, length(v_title)) = v_title)) then
      perform horsegpt.post_tell(p, p_user, 'invites', 'live_asked', horsegpt.post_by(p) || v_title, left(p.body, 140));
    end if;
  elsif p_what in ('yes', 'no') then
    if p_what = 'yes' and exists (select 1 from horsegpt.post_people w where w.post_id = p_post and w.user_id = v_me and w.part in ('speaker', 'moderator')) and not horsegpt.live_ages_ok(p_post, v_me) then
      raise exception 'HG_GUEST_AGE' using errcode = '42501';
    end if;
    update horsegpt.post_people w set said = p_what, stream_id = null, watch_url = null where w.post_id = p_post and w.user_id = v_me and w.part in ('coauthor', 'speaker', 'moderator');
    if not found then raise exception 'HG_NOT_FOUND' using errcode = '22023'; end if;
  elsif p_what = 'out' and v_boss then delete from horsegpt.post_people w where w.post_id = p_post and w.user_id = p_user and w.part in ('coauthor', 'speaker', 'moderator');
  else raise exception 'HG_NOT_YOURS' using errcode = '42501'; end if;
end $$;

-- The host starts and ends a live. Starting tells whoever asked for a reminder.
create or replace function horsegpt.live_do(p_post uuid, p_what text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); l horsegpt.post_lives%rowtype; w_post horsegpt.posts%rowtype; r record;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  select * into w_post from horsegpt.posts x where x.id = p_post;
  select o.* into l from horsegpt.post_lives o join horsegpt.posts p on p.id = o.post_id where o.post_id = p_post and p.author = v_me and p.state = 'live' for update of o;
  if l.id is null then raise exception 'HG_NOT_YOURS' using errcode = '42501'; end if;
  if p_what = 'start' and l.state = 'soon' then
    update horsegpt.post_lives o set state = 'live', started_at = now() where o.id = l.id;
    for r in select w.user_id from horsegpt.post_people w where w.post_id = p_post and w.part = 'remind' limit horsegpt.setting_int('social_bell_max', 500) loop
      perform horsegpt.post_tell(w_post, r.user_id, 'follows', 'live_now', horsegpt.post_by(w_post) || ' is live now', left(w_post.body, 140));
    end loop;
  elsif p_what = 'end' and l.state <> 'ended' then
    update horsegpt.post_lives o set state = 'ended', ended_at = now() where o.id = l.id;
    update horsegpt.post_people w set watch_url = null, stream_id = null where w.post_id = p_post;
  else raise exception 'HG_CLOSED' using errcode = '22023'; end if;
end $$;
-- Keeps where a host's or guest's own camera or voice plays from. Only our server calls it, with the address the video service gave it; no stream takes it away again.
create or replace function horsegpt.live_stream_set(p_user uuid, p_post uuid, p_stream text, p_watch text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_stream is null then update horsegpt.post_people w set stream_id = null, watch_url = null where w.post_id = p_post and w.user_id = p_user; return; end if;
  if not horsegpt.flag_on('social_live_phone') then raise exception 'HG_CLOSED' using errcode = '22023'; end if;
  update horsegpt.post_people w set stream_id = p_stream, watch_url = p_watch where w.post_id = p_post and w.user_id = p_user and w.part in ('host', 'speaker') and w.said = 'yes' and horsegpt.account_active(p_user)
     and exists (select 1 from horsegpt.post_lives l join horsegpt.posts p on p.id = l.post_id where l.post_id = p_post and p.state = 'live' and p.hidden_at is null and horsegpt.live_state(l) <> 'ended');
  if not found then raise exception 'HG_NOT_YOURS' using errcode = '42501'; end if;
exception when unique_violation then raise exception 'HG_NOT_YOURS' using errcode = '42501';
end $$;
-- The recording of a live its host kept, or a file on a live already over. In a group that looks at posts first, an admin looks at it too. Answers with where the post stands.
create or replace function horsegpt.live_replay_set(p_post uuid, p_path text, p_seconds integer)
returns text language plpgsql security definer set search_path = '' as $$
declare v_was text; w_post horsegpt.posts%rowtype;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  select x.file_path into v_was from horsegpt.post_extras x where x.post_id = p_post;
  if p_path is null or not horsegpt.post_file_home(p_post, (select o.as_profile from horsegpt.posts o where o.id = p_post), p_path) then raise exception 'HG_NOT_YOURS' using errcode = '42501'; end if;
  update horsegpt.post_extras x set file_path = p_path, file_kind = case when l.kind = 'sound' then 'sound' else 'video' end, file_name = 'Replay', file_seconds = greatest(0, least(coalesce(p_seconds, 0), 360000))
    from horsegpt.post_lives l join horsegpt.posts p on p.id = l.post_id where x.post_id = p_post and l.post_id = p_post and p.author = (select auth.uid()) and l.state = 'ended';
  if not found then raise exception 'HG_NOT_YOURS' using errcode = '42501'; end if;
  select * into w_post from horsegpt.posts o where o.id = p_post;
  if w_post.state = 'live' and v_was is distinct from p_path and not horsegpt.group_admin(w_post.group_id) and exists (select 1 from horsegpt.groups g where g.id = w_post.group_id and g.approve_posts) then
    w_post.state := 'waiting';
    perform horsegpt.post_place(p_post, w_post.state);
    perform horsegpt.post_ask_group(p_post);
  end if;
  return w_post.state;
end $$;

create or replace function horsegpt.set_save(p_kind text, p_name text, p_about text default null, p_id uuid default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); v_id uuid := p_id;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  if p_kind <> 'folder' and not horsegpt.flag_on('social_podcasts') then raise exception 'HG_CLOSED' using errcode = '22023'; end if;
  if v_id is not null then
    update horsegpt.post_sets s set name = btrim(left(p_name, 80)), about = nullif(btrim(left(coalesce(p_about, ''), 1000)), '') where s.id = v_id and s.owner_id = v_me;
    if not found then raise exception 'HG_NOT_YOURS' using errcode = '42501'; end if;
    return v_id;
  end if;
  if (select count(*) from horsegpt.post_sets s where s.owner_id = v_me) >= horsegpt.setting_int('post_sets_max', 50) then raise exception 'HG_RATE_LIMIT: % at most', horsegpt.setting_int('post_sets_max', 50) using errcode = '54000'; end if;
  insert into horsegpt.post_sets (owner_id, kind, name, about) values (v_me, p_kind, btrim(left(p_name, 80)), nullif(btrim(left(coalesce(p_about, ''), 1000)), '')) returning id into v_id;
  return v_id;
exception when unique_violation then raise exception 'HG_SAME_NAME' using errcode = '22023';
end $$;
create or replace function horsegpt.set_drop(p_set uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  delete from horsegpt.post_sets s where s.id = p_set and s.owner_id = (select auth.uid());
end $$;
-- Adds a post or takes it out. A post without a name goes in no series or podcast: those say whose they are. A series or podcast holds only its owner's posts; a folder holds whatever its people can see.
create or replace function horsegpt.set_put(p_set uuid, p_post uuid, p_on boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); s horsegpt.post_sets%rowtype;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  select * into s from horsegpt.post_sets o where o.id = p_set;
  if s.id is null or not (s.owner_id = v_me or (s.kind = 'folder' and horsegpt.set_open(p_set))) then raise exception 'HG_NOT_YOURS' using errcode = '42501'; end if;
  if not coalesce(p_on, false) then delete from horsegpt.post_set_items i where i.set_id = p_set and i.post_id = p_post and (s.owner_id = v_me or i.added_by = v_me); return; end if;
  if not exists (select 1 from horsegpt.posts p where p.id = p_post and p.kind = 'post' and horsegpt.post_open(p) and (s.kind = 'folder' or (p.author = v_me and not horsegpt.post_nameless(p.id)))) then raise exception 'HG_NOT_FOUND' using errcode = '22023'; end if;
  if (select count(*) from horsegpt.post_set_items i where i.set_id = p_set) >= horsegpt.setting_int('post_saves_max', 1000) then raise exception 'HG_RATE_LIMIT: % at most', horsegpt.setting_int('post_saves_max', 1000) using errcode = '54000'; end if;
  insert into horsegpt.post_set_items (set_id, post_id, added_by) values (p_set, p_post, v_me) on conflict do nothing;
end $$;
-- Who is on a folder. Its name and words reach them, so the rule for private messages between an adult and somebody under 18 holds for everybody on it.
-- Whoever left is asked once, and is back only if they say yes.
create or replace function horsegpt.set_person(p_set uuid, p_user uuid, p_on boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); s horsegpt.post_sets%rowtype; v_on boolean := coalesce(p_on, false); v_was text; v_now text;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  select * into s from horsegpt.post_sets o where o.id = p_set and o.kind = 'folder';
  if s.id is null or not (s.owner_id = v_me or p_user = v_me) then raise exception 'HG_NOT_YOURS' using errcode = '42501'; end if;
  if p_user = s.owner_id then raise exception 'HG_NOT_FOUND' using errcode = '22023'; end if;
  select w.said into v_was from horsegpt.post_set_people w where w.set_id = p_set and w.user_id = p_user;
  if s.owner_id <> v_me and coalesce(v_was, 'none') not in ('yes', 'asked') then raise exception 'HG_NOT_YOURS' using errcode = '42501'; end if;
  if v_on and (not horsegpt.account_active(p_user) or horsegpt.blocked_either(case when v_me = p_user then s.owner_id else p_user end)
     or (v_was is null and not (horsegpt.follows_member(v_me, p_user) or horsegpt.follows_member(p_user, v_me)))) then raise exception 'HG_NOT_FOUND' using errcode = '22023'; end if;
  if v_on and exists (select 1 from (select s.owner_id as id union select w.user_id from horsegpt.post_set_people w where w.set_id = p_set and w.said in ('yes', 'asked')) o
     where o.id <> p_user and (horsegpt.youth_message_rule(o.id, p_user) <> 'ok' or horsegpt._msg_parent_off(o.id, p_user, false))) then raise exception 'HG_FOLDER_AGE' using errcode = '42501'; end if;
  if v_me = p_user then v_now := case when v_on then 'yes' when v_was = 'asked' then 'no' else 'left' end;
  elsif v_on then
    if v_was = 'no' then raise exception 'HG_LEFT' using errcode = '42501'; end if;
    v_now := case v_was when 'left' then 'asked' when 'asked' then 'asked' else 'yes' end;
    if coalesce(v_was, 'out') not in ('yes', 'asked') and (select count(*) from horsegpt.post_set_people w where w.set_id = p_set and w.said in ('yes', 'asked')) >= horsegpt.setting_int('post_set_people_max', 50) then
      raise exception 'HG_RATE_LIMIT: % at most', horsegpt.setting_int('post_set_people_max', 50) using errcode = '54000';
    end if;
  else v_now := case v_was when 'yes' then 'out' when 'asked' then 'no' else v_was end; end if;
  if v_now is null or v_now is not distinct from v_was then return; end if;
  insert into horsegpt.post_set_people as w (set_id, user_id, said) values (p_set, p_user, v_now) on conflict (set_id, user_id) do update set said = excluded.said;
  if v_was is null then
    -- One word about folders from the same member in that many days, however often a folder is made again.
    perform pg_advisory_xact_lock(hashtextextended('folder_shared:' || v_me::text || p_user::text, 0));
    if not exists (select 1 from horsegpt.notifications n where n.user_id = p_user and n.kind = 'folder_shared' and n.actor = v_me
       and n.created_at > now() - interval '1 day' * horsegpt.setting_int('friend_ask_again_days', 7)) then
      perform horsegpt.notify(p_user, 'invites', 'folder_shared', coalesce(horsegpt.display_name(v_me), 'A member') || ' shared a folder with you', s.name, '/feed/sets/' || p_set, v_me, 'member', v_me);
    end if;
  elsif v_now = 'asked' then perform horsegpt.notify(p_user, 'invites', 'folder_asked', coalesce(horsegpt.display_name(v_me), 'A member') || ' asks you back to a shared folder', null, '/feed/sets/' || p_set, v_me, 'member', v_me); end if;
end $$;

-- Asking to be friends follows the other member; a yes follows back. Nothing else changes, and a no is never told.
-- A request taken back stays on record: it counts toward the day's limit, and asking the same member again is told only after the days Admin set.
create or replace function horsegpt.friend_ask(p_user uuid, p_what text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); v_name text := coalesce(horsegpt.display_name((select auth.uid())), 'A member'); a_was horsegpt.friend_asks%rowtype;
begin
  if not horsegpt.is_member() or p_user is null or p_user = v_me or not horsegpt.account_active(p_user) or horsegpt.blocked_either(p_user) then raise exception 'HG_NOT_FOUND' using errcode = '22023'; end if;
  if p_what = 'no' then update horsegpt.friend_asks a set answered = 'no' where a.from_id = p_user and a.to_id = v_me and a.answered is null; return; end if;
  if p_what = 'take_back' then update horsegpt.friend_asks a set answered = 'taken_back' where a.from_id = v_me and a.to_id = p_user and a.answered is null; return; end if;
  if p_what = 'yes' or exists (select 1 from horsegpt.friend_asks a where a.from_id = p_user and a.to_id = v_me and a.answered is null) then
    update horsegpt.friend_asks a set answered = 'yes' where a.from_id = p_user and a.to_id = v_me and a.answered is null;
    if not found then raise exception 'HG_NOT_FOUND' using errcode = '22023'; end if;
    if not horsegpt.follows_member(v_me, p_user) then insert into horsegpt.follows (follower, target_kind, target_id) values (v_me, 'member', p_user); end if;
    perform horsegpt.notify(p_user, 'follows', 'friend_yes', v_name || ' said yes. You are friends now.', null, '/members/' || horsegpt.member_no_of(v_me), v_me, 'member', v_me);
  elsif p_what = 'ask' then
    if (select count(*) from horsegpt.friend_asks a where a.from_id = v_me and a.asked_at > now() - interval '1 day') >= horsegpt.setting_int('friend_asks_per_day', 30) then
      raise exception 'HG_RATE_LIMIT: % a day; try again tomorrow', horsegpt.setting_int('friend_asks_per_day', 30) using errcode = '54000';
    end if;
    if not horsegpt.follows_member(v_me, p_user) then insert into horsegpt.follows (follower, target_kind, target_id) values (v_me, 'member', p_user); end if;
    if horsegpt.are_friends(v_me, p_user) then return; end if;
    select * into a_was from horsegpt.friend_asks a where a.from_id = v_me and a.to_id = p_user for update;
    insert into horsegpt.friend_asks (from_id, to_id) values (v_me, p_user)
      on conflict (from_id, to_id) do update set answered = null, asked_at = now() where friend_asks.answered in ('yes', 'taken_back'); -- friends once and not now, or taken back: asked afresh
    if found and (a_was.answered is distinct from 'taken_back' or a_was.asked_at < now() - interval '1 day' * horsegpt.setting_int('friend_ask_again_days', 7)) then perform horsegpt.notify(p_user, 'follows', 'friend_asked', v_name || ' wants to be friends', null, '/feed/people', v_me, 'member', v_me); end if;
  else raise exception 'HG_BAD_KIND' using errcode = '22023'; end if;
end $$;

create or replace function horsegpt.note_write(p_post uuid, p_body text, p_source text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare p horsegpt.posts%rowtype;
begin
  select * into p from horsegpt.posts o where o.id = p_post;
  if p.id is null or not horsegpt.note_ok(p) then raise exception 'HG_CLOSED' using errcode = '22023'; end if;
  insert into horsegpt.post_notes (post_id, author, body, source_url) values (p_post, (select auth.uid()), btrim(left(p_body, 500)), nullif(btrim(coalesce(p_source, '')), ''))
  on conflict (post_id, author) do nothing;
  if not found then raise exception 'HG_ONE_NOTE' using errcode = '22023'; end if;
end $$;
-- Says whether a note helps, takes back my own, tells HorseGPT's staff about one (they hear once, and never who said it), or, for them, hides it.
create or replace function horsegpt.note_do(p_note uuid, p_what text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); n horsegpt.post_notes%rowtype; r record;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  select * into n from horsegpt.post_notes o where o.id = p_note and o.hidden_at is null;
  if n.id is null or not horsegpt.can_see_post(n.post_id) then raise exception 'HG_NOT_FOUND' using errcode = '22023'; end if;
  if p_what in ('helpful', 'not_helpful') and n.author <> v_me then
    insert into horsegpt.post_note_votes (note_id, user_id, helpful) values (p_note, v_me, p_what = 'helpful') on conflict (note_id, user_id) do update set helpful = excluded.helpful, voted_at = now();
  elsif p_what = 'report' and n.author <> v_me then
    if exists (select 1 from horsegpt.notifications o where o.kind = 'note_reported' and o.ref_id = p_note) then return; end if;
    for r in select ad.user_id from horsegpt.admins ad loop
      perform horsegpt.notify(r.user_id, 'safety', 'note_reported', 'A note on a post was reported', n.body, '/feed/' || n.post_id, null, 'post_note', p_note);
    end loop;
  elsif p_what = 'delete' and n.author = v_me then delete from horsegpt.post_notes o where o.id = p_note;
  elsif p_what = 'hide' and horsegpt.is_admin() then update horsegpt.post_notes o set hidden_at = now() where o.id = p_note;
  else raise exception 'HG_NOT_YOURS' using errcode = '42501'; end if;
end $$;

create or replace function horsegpt.post_boost(p_post uuid)
returns integer language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); v_most int := horsegpt.setting_int('boosts_per_week', 3); v_used int;
begin
  if not horsegpt.flag_on('social_boosts') or not exists (select 1 from horsegpt.posts p where p.id = p_post and p.state = 'live' and p.kind = 'post' and p.author <> v_me and coalesce(p.circle, p.audience) = 'everyone' and horsegpt.post_open(p)) then
    raise exception 'HG_CLOSED' using errcode = '22023';
  end if;
  select count(*) into v_used from horsegpt.post_boosts b where b.user_id = v_me and b.boosted_at > now() - interval '7 days';
  if v_used >= v_most then raise exception 'HG_BOOSTS_USED' using errcode = '54000'; end if;
  insert into horsegpt.post_boosts (post_id, user_id) values (p_post, v_me) on conflict do nothing;
  if not found then raise exception 'HG_BOOSTED' using errcode = '22023'; end if;
  return v_most - v_used - 1;
end $$;

-- The notice a parent gets about phone numbers, as it was; it no longer needs a horse.
CREATE OR REPLACE FUNCTION horsegpt.tell_parent_of_numbers(p_animal uuid, p_what text, p_link text, p_who uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_horse text;
begin
  if p_who is null or not horsegpt.is_minor_account(p_who) then return; end if;
  select left(coalesce(a.barn_name, a.name), 80) into v_horse from horsegpt.animals a where a.id = p_animal;
  perform horsegpt.notify(p.user_id, 'safety', 'child_shared_numbers', left(horsegpt.display_name(p_who), 80) || ' put phone numbers on a ' || p_what || coalesce(' for ' || v_horse, ''),
      'Anyone who opens the link sees them. Open it to check what shows.', p_link, p_who)
    from (select distinct lp.user_id from horsegpt_lockbox.links lm join horsegpt_lockbox.guardian_links g on g.minor_link = lm.link_id
            join horsegpt_lockbox.links lp on lp.link_id = g.guardian_link
           where lm.user_id = p_who and g.approved_at is not null and g.ended_at is null) p;
end $function$;
-- Comments, as they were, with one more hand on a live's chat.
CREATE OR REPLACE FUNCTION horsegpt.comment_do(p_id uuid, p_what text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_me uuid := (select auth.uid()); c horsegpt.post_comments%rowtype;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  select * into c from horsegpt.post_comments x where x.id = p_id;
  if c.id is null or not horsegpt.can_see_post(c.post_id) or not horsegpt.comment_open(c) then raise exception 'HG_NOT_FOUND' using errcode = '22023'; end if;
  if p_what = 'like' then insert into horsegpt.comment_likes (comment_id, user_id) values (p_id, v_me) on conflict do nothing; return; end if;
  if p_what = 'unlike' then delete from horsegpt.comment_likes l where l.comment_id = p_id and l.user_id = v_me; return; end if;
  -- Whoever helps with a live's chat can hide a comment, but not the host's own.
  if p_what = 'tuck' and exists (select 1 from horsegpt.post_people w join horsegpt.posts p on p.id = w.post_id where w.post_id = c.post_id and w.user_id = v_me and w.part = 'moderator' and w.said = 'yes' and c.author <> p.author) then null;
  elsif horsegpt.post_author(c.post_id) is distinct from v_me then raise exception 'HG_NOT_YOURS' using errcode = '42501'; end if;
  if p_what = 'pin' then
    update horsegpt.post_comments x set pinned_at = null where x.post_id = c.post_id and x.pinned_at is not null;
    update horsegpt.post_comments x set pinned_at = now() where x.id = coalesce(c.parent_id, c.id);
  elsif p_what = 'unpin' then update horsegpt.post_comments x set pinned_at = null where x.id = p_id;
  elsif p_what = 'tuck' then update horsegpt.post_comments x set tucked_at = now(), pinned_at = null where x.id = p_id;
  elsif p_what = 'untuck' then update horsegpt.post_comments x set tucked_at = null where x.id = p_id;
  else raise exception 'HG_BAD_KIND' using errcode = '22023'; end if;
end $function$;

-- The links on my page, or on a page I speak for: the whole list at once, in order.
create or replace function horsegpt.links_save(p_page uuid, p_links jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); v_had text[] := array(select l.url from horsegpt.social_links l where l.url like 'tel:%' and case when p_page is null then l.owner_id = (select auth.uid()) and l.profile_id is null else l.profile_id = p_page end);
begin
  if not horsegpt.is_member() or (p_page is not null and not horsegpt.speaks_for_page(p_page)) then raise exception 'HG_NOT_YOURS' using errcode = '42501'; end if;
  if jsonb_array_length(p_links) > horsegpt.setting_int('social_links_max', 10) then raise exception 'HG_RATE_LIMIT: % at most', horsegpt.setting_int('social_links_max', 10) using errcode = '54000'; end if;
  delete from horsegpt.social_links l where case when p_page is null then l.owner_id = v_me and l.profile_id is null else l.profile_id = p_page end;
  insert into horsegpt.social_links (owner_id, profile_id, kind, label, url, place)
  select v_me, p_page, coalesce(x.v ->> 'kind', 'link'), btrim(left(x.v ->> 'label', 40)), btrim(x.v ->> 'url'), x.n from jsonb_array_elements(p_links) with ordinality x(v, n);
  -- A new phone number on a page is told to the parent of a member under 18, as on a horse's tag.
  if exists (select 1 from jsonb_array_elements(p_links) x(v) where btrim(x.v ->> 'url') like 'tel:%' and btrim(x.v ->> 'url') <> all (v_had)) then
    perform horsegpt.tell_parent_of_numbers(null, 'page', coalesce((select '/profiles/' || pr.slug from horsegpt.profiles pr where pr.id = p_page), '/members/' || horsegpt.member_no_of(v_me)), v_me);
  end if;
exception when check_violation then raise exception 'HG_BAD_LINK' using errcode = '22023';
end $$;

create or replace function horsegpt.day_add(p_seconds integer)
returns void language sql security definer set search_path = '' as $$
  insert into horsegpt.social_days (user_id, on_day, seconds) select (select auth.uid()), current_date, greatest(0, least(p_seconds, 600)) where horsegpt.is_member()
  on conflict (user_id, on_day) do update set seconds = least(86400, social_days.seconds + excluded.seconds);
$$;
create or replace function horsegpt.break_set(p_minutes integer)
returns void language sql security definer set search_path = '' as $$
  insert into horsegpt.social_prefs (user_id, break_minutes) select (select auth.uid()), greatest(0, least(coalesce(p_minutes, 0), 600)) where horsegpt.is_member()
  on conflict (user_id) do update set break_minutes = excluded.break_minutes, updated_at = now();
$$;

-- Who a group is for, posts without a name, and its topics. Only its owner can make it a group for paying members, and only once their price is set.
create or replace function horsegpt.group_more_set(p_group uuid, p_members_only boolean, p_anonymous boolean, p_topics text[])
returns void language plpgsql security definer set search_path = '' as $$
declare g horsegpt.groups%rowtype; v_t text[] := array(select distinct left(btrim(t), 40) from unnest(coalesce(p_topics, '{}')) t where btrim(t) <> '' order by 1);
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  select * into g from horsegpt.groups o where o.id = p_group;
  if not horsegpt.group_admin(p_group) then raise exception 'HG_NOT_ALLOWED: group admins only' using errcode = '42501'; end if;
  if cardinality(v_t) > horsegpt.setting_int('group_topics_max', 10) then raise exception 'HG_RATE_LIMIT: % at most', horsegpt.setting_int('group_topics_max', 10) using errcode = '54000'; end if;
  if coalesce(p_members_only, false) is distinct from g.members_only then
    if g.owner_id <> (select auth.uid()) then raise exception 'HG_NOT_YOURS' using errcode = '42501'; end if;
    if p_members_only and (not horsegpt.flag_on('social_memberships') or not exists (select 1 from horsegpt.learn_creator_plans c where c.creator_id = g.owner_id and c.active)) then raise exception 'HG_NO_PLAN' using errcode = '22023'; end if;
  end if;
  update horsegpt.groups o set members_only = coalesce(p_members_only, false), allow_anonymous = coalesce(p_anonymous, false), topics = v_t where o.id = p_group;
end $$;
create or replace function horsegpt.group_keep(p_group uuid, p_on boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  update horsegpt.group_members m set kept_on_top = coalesce(p_on, false) where m.group_id = p_group and m.user_id = (select auth.uid()) and m.status = 'active';
end $$;

revoke all on function horsegpt.post_ask_with(uuid), horsegpt.posts_went_up(), horsegpt.post_file_home(uuid, uuid, text), horsegpt.post_extras_put(uuid, jsonb), horsegpt.live_shown(uuid), horsegpt.post_write_more(jsonb), horsegpt.post_part(uuid, text, uuid), horsegpt.live_do(uuid, text), horsegpt.live_ages_ok(uuid, uuid), horsegpt.live_stream_set(uuid, uuid, text, text),
  horsegpt.live_replay_set(uuid, text, integer), horsegpt.set_save(text, text, text, uuid), horsegpt.set_drop(uuid), horsegpt.set_put(uuid, uuid, boolean), horsegpt.set_person(uuid, uuid, boolean), horsegpt.friend_ask(uuid, text),
  horsegpt.note_write(uuid, text, text), horsegpt.note_do(uuid, text), horsegpt.post_boost(uuid), horsegpt.links_save(uuid, jsonb), horsegpt.day_add(integer), horsegpt.break_set(integer),
  horsegpt.group_more_set(uuid, boolean, boolean, text[]), horsegpt.group_keep(uuid, boolean) from public, anon, authenticated;
grant execute on function horsegpt.post_write_more(jsonb), horsegpt.post_part(uuid, text, uuid), horsegpt.live_do(uuid, text), horsegpt.live_replay_set(uuid, text, integer),
  horsegpt.set_save(text, text, text, uuid), horsegpt.set_drop(uuid), horsegpt.set_put(uuid, uuid, boolean), horsegpt.set_person(uuid, uuid, boolean), horsegpt.friend_ask(uuid, text), horsegpt.note_write(uuid, text, text),
  horsegpt.note_do(uuid, text), horsegpt.post_boost(uuid), horsegpt.links_save(uuid, jsonb), horsegpt.day_add(integer), horsegpt.break_set(integer), horsegpt.group_more_set(uuid, boolean, boolean, text[]), horsegpt.group_keep(uuid, boolean)
  to authenticated, service_role;
grant execute on function horsegpt.live_stream_set(uuid, uuid, text, text) to service_role;
