-- Corral W31 (Phase 3 Track A), S16: comments plus and poster controls.
--   Replies (post_comments.parent_id, one level shown under the comment), the poster pins comments (pinned_at),
--   a photo in a comment (media_ref, a path in the commenter's own folder), edits with an "edited" mark
--   (edited_at; the Admin's edit window, 0 = no window), reactions on comments (comment_reactions), the poster's
--   own hidden words (comment_filters: a comment with one of them shows only to its writer and the poster), and
--   the poster can turn comments off on a post (posts.comments_off).
-- Additive only. Undo: supabase/undo/UNDO_20261219111500_*.sql.

insert into horsegpt.system_settings (key, value, is_public, owner_only, description, value_kind, min_value, max_value, label, category, unit) values
  ('social_comment_edit_minutes', '0'::jsonb, false, false, 'Minutes a member can edit a comment after posting it. 0 means no window.', 'integer', 0, 1440, 'Comments: edit window', 'Social', 'minutes')
on conflict (key) do nothing;

alter table horsegpt.posts add column comments_off boolean not null default false;
grant insert (comments_off) on horsegpt.posts to authenticated;
grant update (comments_off) on horsegpt.posts to authenticated;

alter table horsegpt.post_comments add column parent_id uuid references horsegpt.post_comments (id) on delete cascade;
alter table horsegpt.post_comments add column pinned_at timestamptz;
alter table horsegpt.post_comments add column media_ref text check (media_ref is null or char_length(media_ref) between 3 and 400);
alter table horsegpt.post_comments add column edited_at timestamptz;
alter table horsegpt.post_comments add column filtered_at timestamptz;
create index post_comments_parent on horsegpt.post_comments (parent_id) where parent_id is not null;
grant insert (parent_id, media_ref) on horsegpt.post_comments to authenticated;
grant update (body, pinned_at) on horsegpt.post_comments to authenticated;

create table horsegpt.comment_reactions (
  comment_id uuid not null references horsegpt.post_comments (id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind text not null check (kind in ('like', 'love', 'congrats')),
  reacted_at timestamptz not null default now(),
  primary key (comment_id, user_id)
);
create table horsegpt.comment_filters (
  owner uuid not null default auth.uid() references auth.users (id) on delete cascade,
  word text not null check (char_length(btrim(word)) between 1 and 60),
  added_at timestamptz not null default now(),
  primary key (owner, word)
);
alter table horsegpt.comment_reactions enable row level security;
alter table horsegpt.comment_filters enable row level security;
grant select, insert, update, delete on horsegpt.comment_reactions to authenticated;
grant select, insert, delete on horsegpt.comment_filters to authenticated;

-- A filtered comment shows only to its writer, the poster and admins. Restrictive, so it narrows the old rule.
create policy post_comments_filtered on horsegpt.post_comments as restrictive for select to authenticated
  using (filtered_at is null or author = (select auth.uid()) or horsegpt.post_author(post_id) = (select auth.uid()) or horsegpt.is_admin());
-- The writer edits their words; the poster pins. The trigger keeps each to their own column.
create policy post_comments_update on horsegpt.post_comments for update to authenticated
  using (author = (select auth.uid()) or horsegpt.post_author(post_id) = (select auth.uid()))
  with check (author = (select auth.uid()) or horsegpt.post_author(post_id) = (select auth.uid()));

create policy comment_reactions_select on horsegpt.comment_reactions for select to authenticated
  using (exists (select 1 from horsegpt.post_comments c where c.id = comment_id));
create policy comment_reactions_insert on horsegpt.comment_reactions for insert to authenticated
  with check (user_id = (select auth.uid()) and horsegpt.is_member() and exists (select 1 from horsegpt.post_comments c where c.id = comment_id));
create policy comment_reactions_update on horsegpt.comment_reactions for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy comment_reactions_delete on horsegpt.comment_reactions for delete to authenticated
  using (user_id = (select auth.uid()));
create policy comment_filters_owner on horsegpt.comment_filters for all to authenticated
  using (owner = (select auth.uid())) with check (owner = (select auth.uid()));

create function horsegpt.post_comments_plus_rules() returns trigger
  language plpgsql security definer set search_path = '' as $$
declare
  v_me uuid := (select auth.uid());
  v_poster uuid;
  v_off boolean;
  v_window integer;
begin
  select p.author, p.comments_off into v_poster, v_off from horsegpt.posts p where p.id = new.post_id;
  if tg_op = 'INSERT' then
    if v_off and new.author is distinct from v_poster then
      raise exception 'HG_COMMENTS_OFF: comments are off on this post' using errcode = '22023';
    end if;
    if new.parent_id is not null and not exists (
      select 1 from horsegpt.post_comments c where c.id = new.parent_id and c.post_id = new.post_id) then
      raise exception 'HG_BAD_PARENT: that reply is not on this post' using errcode = '22023';
    end if;
    if new.media_ref is not null and split_part(new.media_ref, '/', 1) <> new.author::text then
      raise exception 'HG_BAD_MEDIA: a comment photo must be in your own folder' using errcode = '22023';
    end if;
    if new.author is distinct from v_poster and exists (
      select 1 from horsegpt.comment_filters f
      where f.owner = v_poster and strpos(lower(new.body), lower(btrim(f.word))) > 0) then
      new.filtered_at := now();
    end if;
    return new;
  end if;
  if v_me is null then return new; end if;
  if new.body is distinct from old.body then
    if v_me is distinct from old.author then
      raise exception 'HG_NOT_YOURS: only the writer can edit a comment' using errcode = '42501';
    end if;
    v_window := coalesce(horsegpt.social_setting_int('social_comment_edit_minutes'), 0);
    if v_window > 0 and old.created_at < now() - make_interval(mins => v_window) then
      raise exception 'HG_TOO_LATE: the time to edit this comment has passed' using errcode = '22023';
    end if;
    new.edited_at := now();
  end if;
  if new.pinned_at is distinct from old.pinned_at and v_me is distinct from v_poster then
    raise exception 'HG_NOT_YOURS: only the poster can pin comments' using errcode = '42501';
  end if;
  return new;
end;
$$;
alter function horsegpt.post_comments_plus_rules() owner to postgres;
create trigger post_comments_plus_rules before insert or update on horsegpt.post_comments
  for each row execute function horsegpt.post_comments_plus_rules();

-- Extra fields for the comments the caller can see (row security applies: this runs as the caller).
create function horsegpt.comment_extras(p_post uuid)
  returns table (id uuid, parent_id uuid, pinned boolean, media_ref text, edited boolean, filtered boolean,
                 reactions jsonb, my_reaction text, can_pin boolean)
  language sql stable security invoker set search_path = '' as $$
  select c.id, c.parent_id, c.pinned_at is not null, c.media_ref, c.edited_at is not null, c.filtered_at is not null,
         coalesce((select jsonb_object_agg(x.kind, x.n) from (select r.kind, count(*) as n from horsegpt.comment_reactions r
                   where r.comment_id = c.id group by r.kind) x), '{}'::jsonb),
         (select r.kind from horsegpt.comment_reactions r where r.comment_id = c.id and r.user_id = (select auth.uid())),
         horsegpt.post_author(c.post_id) = (select auth.uid())
  from horsegpt.post_comments c where c.post_id = p_post;
$$;
grant execute on function horsegpt.comment_extras(uuid) to authenticated;

-- The comment list (security definer) now leaves out filtered comments for everyone but the writer and poster,
-- and puts pinned comments first. Same columns as before.
CREATE OR REPLACE FUNCTION horsegpt.social_comments(p_post uuid, p_limit integer DEFAULT 50)
 RETURNS TABLE(id uuid, post_id uuid, author uuid, author_name text, author_member_no bigint, body text, created_at timestamp with time zone, mine boolean, hidden boolean, hidden_reason text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select c.id, c.post_id, c.author, coalesce(horsegpt.display_name(c.author), 'Member'), horsegpt.member_no_of(c.author),
         c.body, c.created_at, c.author = (select auth.uid()), c.hidden_at is not null,
         case when c.hidden_at is not null then horsegpt.social_hidden_reason('comment', c.id, c.author) end
  from horsegpt.post_comments c
  where c.post_id = p_post and horsegpt.is_member() and horsegpt.can_see_post(p_post)
    and (c.author = (select auth.uid())
         or (c.hidden_at is null and horsegpt.account_active(c.author) and not horsegpt.blocked_either(c.author))
         or horsegpt.is_admin())
    and (c.filtered_at is null or c.author = (select auth.uid()) or horsegpt.post_author(p_post) = (select auth.uid()) or horsegpt.is_admin())
  order by c.pinned_at desc nulls last, c.created_at
  limit greatest(1, least(coalesce(p_limit, 50), 500));
$function$;
