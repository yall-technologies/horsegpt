-- Everything a member does with posts, comments, lists and choices. Each limit comes from Admin settings.
-- Undo: supabase/undo/UNDO_20261225130300_horsegpt_social_writing.sql

-- What a shared result or show says on a post, read from its own record. Null when this member can't see it. Riders are never named (children ride too).
create or replace function horsegpt.share_facts(p_kind text, p_ref uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select case p_kind
    when 'event' then (select jsonb_build_object('name', e.name, 'slug', e.slug, 'starts_on', e.starts_on) from horsegpt.events e where e.id = p_ref and horsegpt.can_view_event(e.id))
    when 'result' then (select jsonb_build_object('place', x.place, 'time_text', x.time_text, 'horse_name', x.horse_name, 'event_name', coalesce(e.name, 'Result'), 'class_name', c.name, 'event_date', e.starts_on)
      from horsegpt.results x left join horsegpt.events e on e.id = x.event_id left join horsegpt.classes c on c.id = x.class_id
     where x.id = p_ref and (horsegpt.can_run_event(x.event_id) or (x.status in ('unofficial', 'official', 'corrected')
       and (horsegpt.result_public_ok(x.id, x.event_id, x.class_id, x.data_source_id, x.rider_profile_id, x.rider_opt_in, x.rider_name, x.horse_name, x.animal_id, x.registry_horse_id)
         or (x.rider_profile_id is not null and horsegpt.owns_profile(x.rider_profile_id)) or (x.animal_id is not null and horsegpt.can_edit_animal(x.animal_id)))))) end;
$$;

-- Hashtags are read out of the words, what a live post said before an edit is kept, and a shared card says what the record says, whatever was sent.
create or replace function horsegpt.posts_words()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' and new.share_kind in ('result', 'event') and (select auth.uid()) is not null then
    new.share_snapshot := horsegpt.share_facts(new.share_kind, new.share_ref);
    if new.share_snapshot is null then raise exception 'HG_NOT_FOUND' using errcode = '22023'; end if;
  end if;
  if tg_op = 'INSERT' or new.body is distinct from old.body then
    new.topics := coalesce((select array_agg(x.t order by x.n) from (
      select lower(m[1]) as t, min(n) as n from regexp_matches(coalesce(new.body, ''), '#([[:alnum:]_]{2,40})', 'g') with ordinality r(m, n)
       where m[1] ~ '[[:alpha:]]' group by 1 order by 2 limit horsegpt.setting_int('topics_per_post', 10)) x), '{}');
  end if;
  if tg_op = 'UPDATE' and new.body is distinct from old.body and old.state = 'live' and new.state = 'live' then
    insert into horsegpt.post_edits (post_id, body, circle, circle_ref, group_id)
    values (old.id, old.body, coalesce(old.circle, old.audience), coalesce(old.circle_ref, old.team_profile_id), old.group_id);
    new.edited_at := now();
  end if;
  return new;
end $$;
-- A post changes through post_write only, so an edit follows the same rules as a new post.
revoke update on horsegpt.posts from authenticated;
create trigger posts_words before insert or update of body on horsegpt.posts for each row execute function horsegpt.posts_words();

create or replace function horsegpt.guard_social_rows()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_limit int; v_count int;
begin
  if tg_op = 'INSERT' then
    if new.hidden_at is not null or new.hidden_by is not null then
      raise exception 'That field cannot be set' using errcode = '42501';
    end if;
    if not horsegpt.is_admin() then
      if tg_table_name = 'posts' then
        v_limit := case when new.kind = 'story' then horsegpt.setting_int('stories_per_day', 50) else horsegpt.setting_int('posts_per_day', 30) end;
        select count(*) into v_count from horsegpt.posts p where p.author = new.author and p.kind = new.kind and p.created_at > now() - interval '1 day';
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
end $$;

-- A page's photos live under the page, not under whoever put them up. Path: page/<page id>/<post id>/<file>.
create or replace function horsegpt.page_file_mine(p_name text)
returns boolean language sql stable security definer set search_path = '' as $$
  select split_part(p_name, '/', 1) = 'page' and exists (select 1 from horsegpt.profiles pr where pr.id::text = split_part(p_name, '/', 2) and horsegpt.speaks_for_page(pr.id));
$$;
create policy horsegpt_post_media_page_insert on storage.objects for insert to authenticated with check (bucket_id = 'post-media' and horsegpt.page_file_mine(name));
create policy horsegpt_post_media_page_select on storage.objects for select to authenticated using (bucket_id = 'post-media' and horsegpt.page_file_mine(name));
-- The folder a post's files belong in: the page's when a page posts, else the writer's own.
create or replace function horsegpt.post_home(p_post uuid, p_page uuid)
returns text language sql stable security definer set search_path = '' as $$
  select coalesce('page/' || p_page::text, (select auth.uid())::text);
$$;
-- A photo on a post its group looked at first stays the photo they looked at.
create or replace function horsegpt.post_file_free(p_name text)
returns boolean language sql stable security definer set search_path = '' as $$
  select not exists (select 1 from horsegpt.posts p join horsegpt.groups g on g.id = p.group_id where p_name = any (p.media) and p.state in ('live', 'waiting') and g.approve_posts);
$$;
create policy horsegpt_post_media_kept on storage.objects as restrictive for delete to authenticated using (bucket_id <> 'post-media' or horsegpt.post_file_free(name));

-- Tells one person about a post. A page's post is from the page, so the notice names no member.
create or replace function horsegpt.post_tell(p horsegpt.posts, p_user uuid, p_category text, p_kind text, p_title text, p_body text, p_link text default null)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if p.as_profile is not null and (p_user = p.author or exists (select 1 from horsegpt.blocks b where (b.blocker, b.blocked) in ((p_user, p.author), (p.author, p_user)))) then return; end if;
  perform horsegpt.notify(p_user, p_category, p_kind, p_title, p_body, coalesce(p_link, '/posts/' || p.id), case when p.as_profile is null then p.author end, 'post', p.id);
end $$;

-- A draft or a post waiting for its day tells nobody. Several reactions to one post are one unread line, not one each.
create or replace function horsegpt.on_social_insert()
returns trigger language plpgsql security definer set search_path = '' as $$
declare p horsegpt.posts%rowtype; v_to uuid;
begin
  select * into p from horsegpt.posts x where x.id = new.post_id;
  if p.id is null or p.state <> 'live' then return null; end if;
  if tg_table_name = 'post_comments' then
    if new.parent_id is not null then select c.author into v_to from horsegpt.post_comments c where c.id = new.parent_id; end if;
    if v_to is not null and v_to <> p.author then
      perform horsegpt.notify(v_to, 'comments', 'new_reply', 'New reply to your comment', left(new.body, 140), '/posts/' || new.post_id, new.author, 'post', new.post_id);
    end if;
    if not exists (select 1 from horsegpt.feed_choices x where x.user_id = p.author and x.choice = 'restrict' and x.target = new.author::text) then
      perform horsegpt.notify(p.author, 'comments', 'new_comment', 'New comment on your post', left(new.body, 140), '/posts/' || new.post_id, new.author, 'post', new.post_id);
    end if;
  elsif tg_table_name = 'post_reactions' then
    if not exists (select 1 from horsegpt.notifications n where n.user_id = p.author and n.kind = 'new_reaction' and n.ref_id = p.id and n.read_at is null) then
      perform horsegpt.notify(p.author, 'reactions', 'new_reaction', case when p.kind = 'story' then 'Someone reacted to your story' else 'Someone reacted to your post' end, null,
        '/posts/' || new.post_id, new.user_id, 'post', new.post_id);
    end if;
  elsif tg_table_name = 'post_tags' and new.tag_kind = 'member' then
    perform horsegpt.post_tell(p, new.tag_id, 'mentions', 'mentioned', 'You were tagged in a post', null);
  end if;
  return null;
end $$;

-- Stores who a post is for. A plain live post keeps the older columns; anything else stays closed to them and says so in circle.
create or replace function horsegpt.post_place(p_post uuid, p_state text)
returns void language plpgsql security definer set search_path = '' as $$
declare p horsegpt.posts%rowtype; v_aud text; v_ref uuid; v_plain boolean;
begin
  select * into p from horsegpt.posts x where x.id = p_post for update;
  v_aud := coalesce(p.circle, p.audience);
  v_ref := coalesce(p.circle_ref, p.team_profile_id);
  v_plain := p_state = 'live' and p.kind = 'post' and p.as_profile is null and v_aud in ('everyone', 'followers', 'team', 'only_me');
  update horsegpt.posts x set state = p_state, state_at = now(), state_before = case when p_state not in ('archived', 'deleted') then null when x.state = p_state then x.state_before else x.state end,
         audience = case when v_plain then v_aud else 'only_me' end, team_profile_id = case when v_plain and v_aud = 'team' then v_ref end,
         circle = case when v_plain then null else v_aud end, circle_ref = case when v_plain then null else v_ref end
   where x.id = p_post;
end $$;

-- A group that blocks links: true when these words hold one and their writer doesn't run the group. post_write asks it, and post_next asks it again later.
create or replace function horsegpt.group_link_stop(p_group uuid, p_author uuid, p_body text, p_place text, p_alts text[], p_poll text[])
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from horsegpt.groups g where g.id = p_group and g.block_links)
    and concat_ws(' ', p_body, p_place, array_to_string(p_alts, ' '), array_to_string(p_poll, ' ')) ~* '(https?://|www\.)'
    and not exists (select 1 from horsegpt.group_members m where m.group_id = p_group and m.user_id = p_author and m.status = 'active' and m.role in ('owner', 'admin'));
$$;

-- Where a kept post may go today: 'live', 'waiting' when its group looks first, or 'draft' when its writer could no longer post it there.
-- It asks about the writer, not about whoever is signed in, because a post can go up while its writer is away.
create or replace function horsegpt.post_next(p horsegpt.posts)
returns text language sql stable security definer set search_path = '' as $$
  select case
    when not horsegpt.account_active(p.author) then 'draft'
    when p.as_profile is not null and not horsegpt.page_voice(p.as_profile, p.author) then 'draft'
    when coalesce(p.circle, p.audience) = 'team' and not exists (select 1 from horsegpt.profiles pr where pr.id = coalesce(p.circle_ref, p.team_profile_id) and pr.owner_id = p.author)
      and not exists (select 1 from horsegpt.org_members m where m.profile_id = coalesce(p.circle_ref, p.team_profile_id) and m.user_id = p.author and m.status = 'active') then 'draft'
    when p.group_id is null then 'live'
    when not exists (select 1 from horsegpt.group_members m where m.group_id = p.group_id and m.user_id = p.author and m.status = 'active') then 'draft'
    when horsegpt.pair_chat_rule(array(select m.user_id from horsegpt.group_members m where m.group_id = p.group_id and m.status = 'active')) <> 'ok' then 'draft'
    when horsegpt.group_link_stop(p.group_id, p.author, p.body, p.place, p.alts, p.poll_options) then 'draft'
    when (select g.approve_posts from horsegpt.groups g where g.id = p.group_id)
      and not exists (select 1 from horsegpt.group_members m where m.group_id = p.group_id and m.user_id = p.author and m.status = 'active' and m.role in ('owner', 'admin')) then 'waiting'
    else 'live' end;
$$;

-- Tells a group's owner and admins that a post is waiting for them.
create or replace function horsegpt.post_ask_group(p_post uuid)
returns void language sql security definer set search_path = '' as $$
  select horsegpt.notify(m.user_id, 'invites', 'group_post_waiting', 'A post is waiting in ' || g.name, null, '/groups/' || g.slug || '?show=waiting', p.author, 'group', g.id)
    from horsegpt.posts p join horsegpt.groups g on g.id = p.group_id join horsegpt.group_members m on m.group_id = g.id
   where p.id = p_post and m.status = 'active' and m.role in ('owner', 'admin');
$$;

-- Tells the people a new live post is for: a group, whoever has the bell on, and the writer of the post it shares.
create or replace function horsegpt.post_announce(p_post uuid, p_tags boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare p horsegpt.posts%rowtype; v_name text; v_aud text; g horsegpt.groups%rowtype; r record;
begin
  select * into p from horsegpt.posts x where x.id = p_post;
  if p.id is null or p.state <> 'live' then return; end if;
  v_aud := coalesce(p.circle, p.audience);
  v_name := coalesce((select pr.name from horsegpt.profiles pr where pr.id = p.as_profile), horsegpt.display_name(p.author), 'A member');
  if p.group_id is not null then
    select * into g from horsegpt.groups x where x.id = p.group_id;
    for r in select m.user_id from horsegpt.group_members m where m.group_id = p.group_id and m.status = 'active' and m.user_id <> p.author limit horsegpt.setting_int('social_bell_max', 500) loop
      perform horsegpt.post_tell(p, r.user_id, 'comments', 'group_post', 'New post in ' || g.name, null, '/groups/' || g.slug);
    end loop;
  elsif p.kind = 'post' and v_aud in ('everyone', 'followers') then
    for r in select f.follower from horsegpt.follows f where f.alerts and f.follower <> p.author
              and ((p.as_profile is null and f.target_kind = 'member' and f.target_id = p.author) or (f.target_kind = 'profile' and f.target_id = p.as_profile))
              limit horsegpt.setting_int('social_bell_max', 500) loop
      perform horsegpt.post_tell(p, r.follower, 'follows', 'new_post', v_name || ' posted', left(p.body, 140));
    end loop;
  end if;
  if p.quote_of is not null and v_aud = 'everyone' then
    perform horsegpt.post_tell(p, (select q.author from horsegpt.posts q where q.id = p.quote_of), 'mentions', 'reposted', v_name || ' shared your post', left(p.body, 140));
  end if;
  if p_tags then
    for r in select t.tag_id from horsegpt.post_tags t where t.post_id = p.id and t.tag_kind = 'member' loop
      perform horsegpt.post_tell(p, r.tag_id, 'mentions', 'mentioned', 'You were tagged in a post', null);
    end loop;
  end if;
end $$;

create or replace function horsegpt.post_write(p jsonb)
returns text language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  v_me uuid := (select auth.uid()); v_id uuid := coalesce((p ->> 'id')::uuid, gen_random_uuid()); old horsegpt.posts%rowtype; g horsegpt.groups%rowtype;
  v_body text := nullif(btrim(coalesce(p ->> 'body', '')), ''); v_kind text := coalesce(p ->> 'kind', 'post'); v_state text := coalesce(p ->> 'state', 'live');
  v_aud text := coalesce(p ->> 'audience', 'followers'); v_ref uuid := (p ->> 'ref')::uuid; v_page uuid := (p ->> 'page')::uuid; v_group uuid; v_quote uuid := (p ->> 'quote')::uuid;
  v_media text[] := array(select jsonb_array_elements_text(coalesce(p -> 'media', '[]'))); v_alts text[] := array(select left(jsonb_array_elements_text(coalesce(p -> 'alts', '[]')), 300));
  v_poll text[] := array(select left(btrim(x), 80) from jsonb_array_elements_text(coalesce(p -> 'poll', '[]')) x where btrim(x) <> '');
  v_days int := coalesce((p ->> 'poll_days')::int, 1); v_at timestamptz := (p ->> 'publish_at')::timestamptz;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  select * into old from horsegpt.posts x where x.id = v_id;
  if old.id is not null and old.author <> v_me then raise exception 'HG_NOT_YOURS' using errcode = '42501'; end if;
  if old.id is not null and old.state in ('deleted', 'archived') then raise exception 'HG_NOT_FOUND' using errcode = '22023'; end if;
  -- Who a post speaks for stays as it is once it is up, and only somebody who still speaks for that page changes it.
  if old.state in ('live', 'waiting') then v_page := old.as_profile; end if;
  if char_length(coalesce(v_body, '')) > horsegpt.setting_int('post_length', 3000) then raise exception 'HG_TOO_LONG' using errcode = '22023'; end if;
  if cardinality(v_media) > horsegpt.setting_int('post_files', 10) then raise exception 'HG_TOO_MANY_FILES' using errcode = '22023'; end if;
  if exists (select 1 from unnest(v_media) m where m like '%..%' or not starts_with(m, horsegpt.post_home(v_id, v_page) || '/')) then raise exception 'HG_NOT_YOURS' using errcode = '42501'; end if;
  if v_kind not in ('post', 'story') or v_state not in ('live', 'draft', 'scheduled') or v_aud not in ('everyone', 'followers', 'friends', 'list', 'team', 'group', 'only_me') then
    raise exception 'HG_BAD_KIND' using errcode = '22023';
  end if;
  if v_body is null and cardinality(v_media) = 0 and p ->> 'share_kind' is null then raise exception 'HG_EMPTY' using errcode = '22023'; end if;
  if v_aud = 'team' and (v_ref is null or not horsegpt.is_team_member(v_ref)) then raise exception 'HG_NOT_YOURS' using errcode = '42501'; end if;
  if v_aud = 'list' and not exists (select 1 from horsegpt.social_lists l where l.id = v_ref and l.owner_id = v_me) then raise exception 'HG_NOT_YOURS' using errcode = '42501'; end if;
  if v_page is not null and (not horsegpt.speaks_for_page(v_page) or v_aud not in ('everyone', 'followers', 'only_me')) then raise exception 'HG_NOT_YOURS' using errcode = '42501'; end if;
  if cardinality(v_poll) = 1 or cardinality(v_poll) > horsegpt.setting_int('poll_choices_max', 4) then raise exception 'HG_BAD_POLL' using errcode = '22023'; end if;
  if v_state = 'scheduled' and (v_at is null or v_at <= now() or v_kind = 'story') then raise exception 'HG_BAD_TIME' using errcode = '22023'; end if;
  if v_aud = 'group' then
    v_group := v_ref; v_ref := null;
    select * into g from horsegpt.groups x where x.id = v_group;
    if v_kind = 'story' or v_page is not null or not horsegpt.in_group(v_group) then raise exception 'HG_NOT_MEMBER' using errcode = '42501'; end if;
    if horsegpt.pair_chat_rule(array(select m.user_id from horsegpt.group_members m where m.group_id = v_group and m.status = 'active')) <> 'ok' then
      raise exception 'HG_DM_NOT_ALLOWED: youth_rule' using errcode = '42501';
    end if;
    if not horsegpt.group_admin(v_group) then
      if horsegpt.group_link_stop(v_group, v_me, v_body, p ->> 'place', v_alts, v_poll) then raise exception 'HG_NO_LINKS' using errcode = '22023'; end if;
      if g.approve_posts and v_state = 'live' and old.state is distinct from 'live' then v_state := 'waiting'; end if;
      if g.approve_posts and v_state = 'live' and (v_group, v_body, v_media, v_alts, nullif(left(btrim(coalesce(p ->> 'place', '')), 80), '')) is distinct from (old.group_id, old.body, old.media, old.alts, old.place) then v_state := 'waiting'; end if;
      if g.approve_posts and v_state = 'scheduled' then raise exception 'HG_BAD_TIME' using errcode = '22023'; end if;
    end if;
  elsif v_aud not in ('list', 'team') then v_ref := null; end if;
  if v_quote is not null and not exists (select 1 from horsegpt.posts q where q.id = v_quote and q.id <> v_id and q.kind = 'post' and coalesce(q.circle, q.audience) = 'everyone' and horsegpt.post_open(q)) then
    raise exception 'HG_NOT_FOUND' using errcode = '22023';
  end if;

  if old.id is null then
    insert into horsegpt.posts (id, author, body, media, audience, circle, circle_ref, state, kind, group_id, as_profile, quote_of, publish_at, place, alts, who_comments, hide_counts,
      poll_options, share_kind, share_ref, share_snapshot, state_at)
    values (v_id, v_me, v_body, v_media, 'only_me', v_aud, v_ref, 'draft', v_kind, v_group, v_page, v_quote, case when v_state = 'scheduled' then v_at end, nullif(left(btrim(coalesce(p ->> 'place', '')), 80), ''), v_alts,
      coalesce(p ->> 'who_comments', 'everyone'), coalesce((p ->> 'hide_counts')::boolean, false), case when cardinality(v_poll) > 1 then v_poll end,
      p ->> 'share_kind', (p ->> 'share_ref')::uuid, case when jsonb_typeof(p -> 'share_snapshot') = 'object' then p -> 'share_snapshot' end, now());
  else
    -- What a post is and who voted stay as they are once it is up; its words, files, place, audience and comment rules can change.
    update horsegpt.posts x set body = v_body, media = v_media, audience = 'only_me', team_profile_id = null, circle = v_aud, circle_ref = v_ref, group_id = v_group,
           as_profile = v_page, publish_at = case when v_state = 'scheduled' then v_at end,
           place = nullif(left(btrim(coalesce(p ->> 'place', '')), 80), ''), alts = v_alts, who_comments = coalesce(p ->> 'who_comments', old.who_comments),
           hide_counts = coalesce((p ->> 'hide_counts')::boolean, old.hide_counts),
           poll_options = case when old.state in ('live', 'waiting') then old.poll_options when cardinality(v_poll) > 1 then v_poll end
     where x.id = v_id;
    if old.state in ('live', 'waiting') and v_state in ('draft', 'scheduled') then raise exception 'HG_BAD_TIME' using errcode = '22023'; end if;
  end if;
  if v_state = 'live' and old.state is distinct from 'live' then
    update horsegpt.posts x set created_at = now(), expires_at = case when v_kind = 'story' then now() + interval '1 hour' * horsegpt.setting_int('story_hours', 24) end,
           poll_ends_at = case when x.poll_options is not null then now() + interval '1 day' * greatest(1, least(v_days, horsegpt.setting_int('poll_days_max', 14))) end where x.id = v_id;
  elsif v_state <> 'live' and cardinality(v_poll) > 1 then
    -- Days a waiting poll stays open, counted from when it goes up.
    update horsegpt.posts x set poll_ends_at = 'epoch'::timestamptz + interval '1 day' * greatest(1, least(v_days, horsegpt.setting_int('poll_days_max', 14))) where x.id = v_id;
  end if;
  perform horsegpt.post_place(v_id, v_state);
  if v_state = 'live' and old.state is distinct from 'live' then perform horsegpt.post_announce(v_id, old.id is not null); end if;
  if v_state = 'waiting' and (old.state is distinct from 'waiting' or old.group_id is distinct from v_group) then perform horsegpt.post_ask_group(v_id); end if;
  return v_state;
end $$;

-- Puts a kept post up: from now, with its poll open for the days it was given.
create or replace function horsegpt.post_go_live(p_post uuid, p_at timestamptz)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update horsegpt.posts x set created_at = p_at, publish_at = null, expires_at = case when x.kind = 'story' then p_at + interval '1 hour' * horsegpt.setting_int('story_hours', 24) end,
         poll_ends_at = case when x.poll_options is not null and x.poll_ends_at < 'epoch'::timestamptz + interval '1 year' then p_at + (x.poll_ends_at - 'epoch'::timestamptz) else x.poll_ends_at end
   where x.id = p_post;
  perform horsegpt.post_place(p_post, 'live');
  perform horsegpt.post_announce(p_post, true);
end $$;

-- Puts up posts whose time has come, if their writer could still post them there today, and empties the oldest of Recently deleted. Runs when anybody opens a feed, so no timed job is needed.
create or replace function horsegpt.posts_publish_due()
returns integer language plpgsql security definer set search_path = '' as $$
declare r record; n int := 0;
begin
  if not horsegpt.is_member() then return 0; end if;
  for r in select p.id, p.author, p.publish_at, horsegpt.post_next(p) as goes from horsegpt.posts p where p.state = 'scheduled' and p.publish_at <= now() order by p.publish_at limit 50 for update skip locked loop
    if r.goes = 'live' then perform horsegpt.post_go_live(r.id, r.publish_at); n := n + 1; continue; end if;
    perform horsegpt.post_place(r.id, r.goes);
    if r.goes = 'waiting' then perform horsegpt.post_ask_group(r.id);
    else perform horsegpt.notify(r.author, 'invites', 'post_not_up', 'Your scheduled post did not go up. It is in your drafts.', null, '/feed/mine?show=drafts', null, 'post', r.id); end if;
  end loop;
  delete from horsegpt.posts p where p.id in (select d.id from horsegpt.posts d where d.state = 'deleted' and d.state_at < now() - interval '1 day' * horsegpt.setting_int('post_restore_days', 30) limit 50 for update skip locked);
  return n;
end $$;

create or replace function horsegpt.post_do(p_post uuid, p_what text)
returns text language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); p horsegpt.posts%rowtype; v_boss boolean; v_pins int; v_to text;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  select * into p from horsegpt.posts x where x.id = p_post for update;
  v_boss := p.group_id is not null and horsegpt.group_admin(p.group_id);
  if p.id is null or not (p.author = v_me or (v_boss and p_what in ('approve', 'refuse', 'pin', 'unpin', 'remove') and horsegpt.post_open(p))
      or (p.as_profile is not null and p.state = 'live' and p_what in ('pin', 'unpin') and horsegpt.speaks_for_page(p.as_profile))) then
    raise exception 'HG_NOT_YOURS' using errcode = '42501';
  end if;
  if p.as_profile is not null and p_what in ('pin', 'unpin') and not horsegpt.speaks_for_page(p.as_profile) then raise exception 'HG_NOT_YOURS' using errcode = '42501'; end if;
  case p_what
    when 'archive' then if p.state <> 'live' then raise exception 'HG_NOT_FOUND' using errcode = '22023'; end if; perform horsegpt.post_place(p.id, 'archived');
    when 'delete' then perform horsegpt.post_place(p.id, 'deleted');
    when 'restore' then
      if p.state not in ('archived', 'deleted') then raise exception 'HG_NOT_FOUND' using errcode = '22023'; end if;
      -- It comes back as what it was, and goes up only where its writer could post it today. One that never went up never goes straight up.
      v_to := horsegpt.post_next(p);
      if p.state = 'deleted' and p.state_before = 'archived' then v_to := 'archived';
      elsif p.state_before in ('draft', 'scheduled') then v_to := 'draft';
      elsif v_to = 'live' and p.state_before = 'waiting' and p.group_id is not null then v_to := 'waiting';
      elsif v_to = 'live' and (p.publish_at is not null or p.poll_ends_at < 'epoch'::timestamptz + interval '1 year') then v_to := 'draft'; end if;
      perform horsegpt.post_place(p.id, v_to);
    when 'approve' then if not v_boss or p.state <> 'waiting' then raise exception 'HG_NOT_FOUND' using errcode = '22023'; end if; perform horsegpt.post_go_live(p.id, now());
    when 'refuse' then if not v_boss or p.state <> 'waiting' then raise exception 'HG_NOT_FOUND' using errcode = '22023'; end if;
      update horsegpt.posts x set group_id = null, circle = 'only_me' where x.id = p.id; perform horsegpt.post_place(p.id, 'draft');
      perform horsegpt.notify(p.author, 'invites', 'group_post_refused', 'Your post was not put up in the group. It is in your drafts.', null, '/feed/mine?show=drafts', null, 'post', p.id);
    when 'remove' then update horsegpt.posts x set group_id = null, circle = 'only_me', pinned_at = null where x.id = p.id; perform horsegpt.post_place(p.id, 'archived');
    when 'pin' then
      if p.state <> 'live' or p.kind <> 'post' or (p.group_id is not null and not v_boss) then raise exception 'HG_NOT_FOUND' using errcode = '22023'; end if;
      select count(*) into v_pins from horsegpt.posts x where x.pinned_at is not null and x.state = 'live' and x.id <> p.id
         and case when p.group_id is not null then x.group_id = p.group_id when p.as_profile is not null then x.as_profile = p.as_profile else x.author = p.author and x.group_id is null and x.as_profile is null end;
      if v_pins >= horsegpt.setting_int('posts_pinned_max', 3) then raise exception 'HG_RATE_LIMIT: % at most', horsegpt.setting_int('posts_pinned_max', 3) using errcode = '54000'; end if;
      update horsegpt.posts x set pinned_at = now() where x.id = p.id;
    when 'unpin' then update horsegpt.posts x set pinned_at = null where x.id = p.id;
    else raise exception 'HG_BAD_KIND' using errcode = '22023';
  end case;
  return (select x.state from horsegpt.posts x where x.id = p.id);
end $$;

create or replace function horsegpt.story_highlight_set(p_post uuid, p_name text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update horsegpt.posts x set highlight = nullif(left(btrim(coalesce(p_name, '')), 40), '') where x.id = p_post and x.author = (select auth.uid()) and x.kind = 'story' and x.state = 'live' and (x.as_profile is null or horsegpt.speaks_for_page(x.as_profile));
  if not found then raise exception 'HG_NOT_YOURS' using errcode = '42501'; end if;
end $$;

create or replace function horsegpt.poll_vote(p_post uuid, p_choice integer)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from horsegpt.posts p where p.id = p_post and p.state = 'live' and horsegpt.post_open(p) and p_choice between 1 and cardinality(p.poll_options) and p.poll_ends_at > now()) then
    raise exception 'HG_CLOSED' using errcode = '22023';
  end if;
  insert into horsegpt.post_votes (post_id, user_id, choice) values (p_post, (select auth.uid()), p_choice) on conflict (post_id, user_id) do update set choice = excluded.choice, voted_at = now();
end $$;

create or replace function horsegpt.post_keep(p_post uuid, p_folder text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid());
begin
  if p_folder is null then delete from horsegpt.post_saves s where s.post_id = p_post and s.user_id = v_me; return; end if;
  if not exists (select 1 from horsegpt.posts p where p.id = p_post and p.state = 'live' and horsegpt.post_open(p)) then raise exception 'HG_NOT_FOUND' using errcode = '22023'; end if;
  if (select count(*) from horsegpt.post_saves s where s.user_id = v_me and s.post_id <> p_post) >= horsegpt.setting_int('post_saves_max', 1000) then
    raise exception 'HG_RATE_LIMIT: % at most', horsegpt.setting_int('post_saves_max', 1000) using errcode = '54000';
  end if;
  insert into horsegpt.post_saves (user_id, post_id, folder) values (v_me, p_post, coalesce(nullif(left(btrim(p_folder), 40), ''), 'Saved'))
  on conflict (user_id, post_id) do update set folder = excluded.folder;
end $$;

-- Marks posts as seen. A video adds the seconds watched and whether it played to the end.
create or replace function horsegpt.posts_seen(p_posts uuid[], p_seconds integer default 0, p_watched boolean default false, p_finished boolean default false)
returns void language sql security definer set search_path = '' as $$
  insert into horsegpt.post_views (post_id, user_id, seconds, watched, finished)
  select p.id, (select auth.uid()), greatest(0, least(coalesce(p_seconds, 0), 86400)), coalesce(p_watched, false), coalesce(p_finished, false)
    from horsegpt.posts p where p.id = any (p_posts[1:100]) and p.state = 'live' and horsegpt.post_open(p)
  on conflict (post_id, user_id) do update set last_at = now(), times = post_views.times + 1, seconds = least(post_views.seconds + excluded.seconds, 86400),
    watched = post_views.watched or excluded.watched, finished = post_views.finished or excluded.finished;
$$;

create or replace function horsegpt.watch_history_clear()
returns void language sql security definer set search_path = '' as $$
  update horsegpt.post_views v set watched = false where v.user_id = (select auth.uid()) and v.watched;
$$;

create or replace function horsegpt.feed_choice_set(p_choice text, p_kind text, p_target text, p_on boolean, p_days integer default null)
returns void language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); v_t text := lower(btrim(coalesce(p_target, ''), ' #'));
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  if not (case p_choice when 'not_for_me' then p_kind = 'post' when 'snooze' then p_kind in ('member', 'profile') when 'favorite' then p_kind in ('member', 'profile') when 'hide' then p_kind = 'member' when 'restrict' then p_kind = 'member'
            when 'follow_topic' then p_kind = 'topic' when 'more_topic' then p_kind = 'topic' when 'less_topic' then p_kind = 'topic' else false end)
     or (p_kind = 'topic' and v_t !~ '^[[:alnum:]_]{2,40}$') or (p_kind <> 'topic' and v_t !~ '^[0-9a-f-]{36}$') or v_t = v_me::text then
    raise exception 'HG_BAD_KIND' using errcode = '22023';
  end if;
  delete from horsegpt.feed_choices c where c.user_id = v_me and c.target_kind = p_kind and c.target = v_t
     and (c.choice = p_choice or (p_choice = 'more_topic' and c.choice = 'less_topic') or (p_choice = 'less_topic' and c.choice in ('more_topic', 'follow_topic')) or (p_choice = 'follow_topic' and c.choice = 'less_topic'));
  if not coalesce(p_on, false) then return; end if;
  if (select count(*) from horsegpt.feed_choices c where c.user_id = v_me and (c.until is null or c.until > now())) >= horsegpt.setting_int('feed_choices_max', 500) then
    raise exception 'HG_RATE_LIMIT: % at most', horsegpt.setting_int('feed_choices_max', 500) using errcode = '54000';
  end if;
  insert into horsegpt.feed_choices (user_id, choice, target_kind, target, until)
  values (v_me, p_choice, p_kind, v_t, case when p_choice = 'snooze' then now() + interval '1 day' * horsegpt.setting_int('snooze_days', 30)
    when p_choice in ('more_topic', 'less_topic') and p_days is not null then now() + interval '1 day' * greatest(1, least(p_days, 365)) end);
end $$;

-- What the member told their feed, with names, so each can be taken back.
create or replace function horsegpt.my_feed_choices()
returns table (choice text, target_kind text, target text, name text, until timestamptz) language sql stable security definer set search_path = '' as $$
  select c.choice, c.target_kind, c.target, case c.target_kind when 'topic' then '#' || c.target when 'member' then coalesce(horsegpt.display_name(c.target::uuid), 'A member')
           when 'profile' then coalesce((select p.name from horsegpt.profiles p where p.id = c.target::uuid and horsegpt.social_page_visible(p.id)), 'A page') end, c.until
    from horsegpt.feed_choices c where c.user_id = (select auth.uid()) and horsegpt.is_member() and c.target_kind <> 'post' and (c.until is null or c.until > now()) order by c.choice, 4;
$$;

create or replace function horsegpt.social_list_save(p_name text, p_inner boolean default false)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); v_id uuid;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  if p_inner then select l.id into v_id from horsegpt.social_lists l where l.owner_id = v_me and l.is_inner; if v_id is not null then return v_id; end if; end if;
  if (select count(*) from horsegpt.social_lists l where l.owner_id = v_me) >= horsegpt.setting_int('social_lists_max', 20) then
    raise exception 'HG_RATE_LIMIT: % at most', horsegpt.setting_int('social_lists_max', 20) using errcode = '54000';
  end if;
  insert into horsegpt.social_lists (owner_id, name, is_inner) values (v_me, btrim(left(p_name, 40)), coalesce(p_inner, false)) returning id into v_id;
  return v_id;
exception when unique_violation then raise exception 'HG_SAME_NAME' using errcode = '22023';
end $$;

create or replace function horsegpt.social_list_drop(p_list uuid)
returns void language sql security definer set search_path = '' as $$
  delete from horsegpt.social_lists l where l.id = p_list and l.owner_id = (select auth.uid());
$$;

create or replace function horsegpt.social_list_put(p_list uuid, p_user uuid, p_on boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid());
begin
  if not exists (select 1 from horsegpt.social_lists l where l.id = p_list and l.owner_id = v_me) then raise exception 'HG_NOT_YOURS' using errcode = '42501'; end if;
  if not coalesce(p_on, false) then delete from horsegpt.social_list_people p where p.list_id = p_list and p.user_id = p_user; return; end if;
  if p_user = v_me or not horsegpt.account_active(p_user) or horsegpt.blocked_either(p_user) or not (horsegpt.follows_member(v_me, p_user) or horsegpt.follows_member(p_user, v_me) or horsegpt.is_connected(v_me, p_user)) then
    raise exception 'HG_NOT_FOUND' using errcode = '22023';
  end if;
  if (select count(*) from horsegpt.social_list_people p where p.list_id = p_list) >= horsegpt.setting_int('social_list_people_max', 200) then
    raise exception 'HG_RATE_LIMIT: % at most', horsegpt.setting_int('social_list_people_max', 200) using errcode = '54000';
  end if;
  insert into horsegpt.social_list_people (list_id, user_id) values (p_list, p_user) on conflict do nothing;
end $$;

-- My friends and the people I follow, and which of my lists each is on.
create or replace function horsegpt.my_people()
returns table (user_id uuid, name text, friend boolean, i_follow boolean, favorite boolean, bell boolean, lists uuid[]) language sql stable security definer set search_path = '' as $$
  with me as (select (select auth.uid()) as uid),
  ids as (select f.target_id as id from horsegpt.follows f, me where f.follower = me.uid and f.target_kind = 'member'
          union select f.follower from horsegpt.follows f, me where f.target_id = me.uid and f.target_kind = 'member' and not f.is_private
          union select lp.user_id from horsegpt.social_list_people lp join horsegpt.social_lists l on l.id = lp.list_id, me where l.owner_id = me.uid)
  select i.id, coalesce(horsegpt.display_name(i.id), 'Member'), horsegpt.are_friends(me.uid, i.id), f.id is not null, exists (select 1 from horsegpt.feed_choices x where x.user_id = me.uid and x.choice = 'favorite' and x.target_kind = 'member' and x.target = i.id::text), coalesce(f.alerts, false),
         array(select lp.list_id from horsegpt.social_list_people lp join horsegpt.social_lists l on l.id = lp.list_id where l.owner_id = me.uid and lp.user_id = i.id)
    from ids i cross join me left join horsegpt.follows f on f.follower = me.uid and f.target_kind = 'member' and f.target_id = i.id
   where horsegpt.is_member() and horsegpt.account_active(i.id) and not horsegpt.blocked_either(i.id)
     and not exists (select 1 from horsegpt.feed_choices x where x.user_id = me.uid and x.choice = 'hide' and x.target = i.id::text) order by 3 desc, 2 limit 1000;
$$;

-- Somebody can take themselves off every list another member keeps; nobody is told.
create or replace function horsegpt.social_lists_leave(p_owner uuid)
returns void language sql security definer set search_path = '' as $$
  delete from horsegpt.social_list_people p using horsegpt.social_lists l where l.id = p.list_id and l.owner_id = p_owner and p.user_id = (select auth.uid());
$$;

create or replace function horsegpt.social_prefs_set(p_audience text, p_who_comments text, p_hide_counts boolean, p_play_next boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  insert into horsegpt.social_prefs (user_id, audience, who_comments, hide_counts, play_next) values ((select auth.uid()), p_audience, p_who_comments, coalesce(p_hide_counts, false), coalesce(p_play_next, false))
  on conflict (user_id) do update set audience = excluded.audience, who_comments = excluded.who_comments, hide_counts = excluded.hide_counts, play_next = excluded.play_next, updated_at = now();
end $$;

create or replace function horsegpt.comment_write(p_post uuid, p_body text, p_parent uuid default null, p_photo text default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); v_id uuid; v_parent uuid;
begin
  if not horsegpt.may_comment(p_post) then raise exception 'HG_CLOSED' using errcode = '42501'; end if;
  if char_length(btrim(coalesce(p_body, ''))) > horsegpt.setting_int('comment_length', 1000) then raise exception 'HG_TOO_LONG' using errcode = '22023'; end if;
  if p_photo is not null and (p_photo not like v_me::text || '/%' or p_photo like '%..%') then raise exception 'HG_NOT_YOURS' using errcode = '42501'; end if;
  if p_parent is not null then
    select coalesce(c.parent_id, c.id) into v_parent from horsegpt.post_comments c where c.id = p_parent and c.post_id = p_post and horsegpt.comment_open(c);
    if v_parent is null then raise exception 'HG_NOT_FOUND' using errcode = '22023'; end if;
  end if;
  insert into horsegpt.post_comments (post_id, author, body, parent_id, photo) values (p_post, v_me, btrim(p_body), v_parent, p_photo) returning id into v_id;
  return v_id;
end $$;

create or replace function horsegpt.comment_edit(p_id uuid, p_body text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_min int := horsegpt.setting_int('comment_edit_minutes', 0);
begin
  if char_length(btrim(coalesce(p_body, ''))) not between 1 and horsegpt.setting_int('comment_length', 1000) then raise exception 'HG_TOO_LONG' using errcode = '22023'; end if;
  update horsegpt.post_comments c set body = btrim(p_body), edited_at = now() where c.id = p_id and c.author = (select auth.uid()) and c.hidden_at is null and horsegpt.can_see_post(c.post_id)
     and (v_min = 0 or c.created_at > now() - interval '1 minute' * v_min);
  if not found then raise exception 'HG_NOT_YOURS' using errcode = '42501'; end if;
end $$;

-- The poster pins a comment to the top or tucks one away; anybody who sees it can like it.
create or replace function horsegpt.comment_do(p_id uuid, p_what text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); c horsegpt.post_comments%rowtype;
begin
  select * into c from horsegpt.post_comments x where x.id = p_id;
  if c.id is null or not horsegpt.can_see_post(c.post_id) or not horsegpt.comment_open(c) then raise exception 'HG_NOT_FOUND' using errcode = '22023'; end if;
  if p_what = 'like' then insert into horsegpt.comment_likes (comment_id, user_id) values (p_id, v_me) on conflict do nothing; return; end if;
  if p_what = 'unlike' then delete from horsegpt.comment_likes l where l.comment_id = p_id and l.user_id = v_me; return; end if;
  if horsegpt.post_author(c.post_id) is distinct from v_me then raise exception 'HG_NOT_YOURS' using errcode = '42501'; end if;
  if p_what = 'pin' then
    update horsegpt.post_comments x set pinned_at = null where x.post_id = c.post_id and x.pinned_at is not null;
    update horsegpt.post_comments x set pinned_at = now() where x.id = coalesce(c.parent_id, c.id);
  elsif p_what = 'unpin' then update horsegpt.post_comments x set pinned_at = null where x.id = p_id;
  elsif p_what = 'tuck' then update horsegpt.post_comments x set tucked_at = now(), pinned_at = null where x.id = p_id;
  elsif p_what = 'untuck' then update horsegpt.post_comments x set tucked_at = null where x.id = p_id;
  else raise exception 'HG_BAD_KIND' using errcode = '22023'; end if;
end $$;

revoke all on function horsegpt.page_file_mine(text), horsegpt.post_file_free(text), horsegpt.post_home(uuid, uuid), horsegpt.post_tell(horsegpt.posts, uuid, text, text, text, text, text), horsegpt.share_facts(text, uuid), horsegpt.posts_words(), horsegpt.post_place(uuid, text), horsegpt.group_link_stop(uuid, uuid, text, text, text[], text[]), horsegpt.post_next(horsegpt.posts), horsegpt.post_ask_group(uuid), horsegpt.post_announce(uuid, boolean), horsegpt.post_write(jsonb), horsegpt.post_go_live(uuid, timestamptz), horsegpt.posts_publish_due(),
  horsegpt.post_do(uuid, text), horsegpt.story_highlight_set(uuid, text), horsegpt.poll_vote(uuid, integer), horsegpt.post_keep(uuid, text), horsegpt.posts_seen(uuid[], integer, boolean, boolean),
  horsegpt.watch_history_clear(), horsegpt.feed_choice_set(text, text, text, boolean, integer), horsegpt.my_feed_choices(), horsegpt.social_list_save(text, boolean), horsegpt.social_list_drop(uuid),
  horsegpt.social_list_put(uuid, uuid, boolean), horsegpt.my_people(), horsegpt.social_lists_leave(uuid), horsegpt.social_prefs_set(text, text, boolean, boolean), horsegpt.comment_write(uuid, text, uuid, text),
  horsegpt.comment_edit(uuid, text), horsegpt.comment_do(uuid, text) from public, anon, authenticated;
grant execute on function horsegpt.page_file_mine(text), horsegpt.post_file_free(text), horsegpt.post_write(jsonb), horsegpt.posts_publish_due(), horsegpt.post_do(uuid, text), horsegpt.story_highlight_set(uuid, text), horsegpt.poll_vote(uuid, integer), horsegpt.post_keep(uuid, text),
  horsegpt.posts_seen(uuid[], integer, boolean, boolean), horsegpt.watch_history_clear(), horsegpt.feed_choice_set(text, text, text, boolean, integer), horsegpt.my_feed_choices(), horsegpt.social_list_save(text, boolean),
  horsegpt.social_list_drop(uuid), horsegpt.social_list_put(uuid, uuid, boolean), horsegpt.my_people(), horsegpt.social_lists_leave(uuid), horsegpt.social_prefs_set(text, text, boolean, boolean),
  horsegpt.comment_write(uuid, text, uuid, text), horsegpt.comment_edit(uuid, text), horsegpt.comment_do(uuid, text) to authenticated;
