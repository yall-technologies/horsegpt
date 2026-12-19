-- Corral W13 (Phase 3 Track A), SO-13 tags.
--   Event tags show on posts next to horse, page and member tags (post_tags already allows 'event').
--   A tagged horse shows the post on its horse page (My Horses reads social_animal_posts through Corral's door); the
--   horse's owner (or a linked parent) can hide one post from that page (post_tag_hides). The post itself stays.
--   Recent tags first in the picker: my_recent_tags(), how many from the new setting social_recent_tags.
--   social_posts also honors "hide from my circle" (W12): it runs as definer, so the posts policy alone can't.
-- Additive only. Undo: supabase/undo/UNDO_20261219110300_*.sql puts back the earlier social_posts body.

insert into horsegpt.system_settings (key, value, is_public, owner_only, description, value_kind, min_value, max_value, label, category, unit) values
  ('social_recent_tags', '8'::jsonb, false, false, 'Recent tags shown first in the post tag picker.', 'integer', 0, 30, 'Recent tags', 'Social', 'tags')
on conflict (key) do nothing;

create table horsegpt.post_tag_hides (
  post_id uuid not null references horsegpt.posts (id) on delete cascade,
  animal_id uuid not null references horsegpt.animals (id) on delete cascade,
  hidden_by uuid not null default auth.uid(),
  created_at timestamptz not null default now(),
  primary key (post_id, animal_id)
);
alter table horsegpt.post_tag_hides owner to postgres;
alter table horsegpt.post_tag_hides enable row level security;
alter table horsegpt.post_tag_hides force row level security;
revoke all on horsegpt.post_tag_hides from public, anon, authenticated;
grant select, insert, delete on horsegpt.post_tag_hides to authenticated;
grant all on horsegpt.post_tag_hides to service_role;
create policy post_tag_hides_owner on horsegpt.post_tag_hides for all to authenticated
  using (horsegpt.horse_owner_or_parent(animal_id))
  with check (horsegpt.horse_owner_or_parent(animal_id) and hidden_by = (select auth.uid()));

-- My most recently used tags, newest first, with names (horses, pages, events I tagged on my own posts).
create function horsegpt.my_recent_tags()
  returns table (tag_kind text, tag_id uuid, name text, last_used timestamptz)
  language sql stable security definer set search_path = '' as $$
  with mine as (
    select t.tag_kind, t.tag_id, max(p.created_at) as last_used
    from horsegpt.post_tags t join horsegpt.posts p on p.id = t.post_id
    where p.author = (select auth.uid()) and t.tag_kind in ('animal', 'profile', 'event')
    group by t.tag_kind, t.tag_id)
  select m.tag_kind, m.tag_id,
         case m.tag_kind
           when 'animal' then (select a.name from horsegpt.animals a where a.id = m.tag_id and horsegpt.social_animal_visible(a.id))
           when 'profile' then (select pr.name from horsegpt.profiles pr where pr.id = m.tag_id and horsegpt.social_page_visible(pr.id))
           else (select e.name from horsegpt.events e where e.id = m.tag_id) end,
         m.last_used
  from mine m
  where horsegpt.is_member()
  order by m.last_used desc
  limit greatest(0, coalesce(horsegpt.social_setting_int('social_recent_tags'), 0));
$$;
alter function horsegpt.my_recent_tags() owner to postgres;
revoke all on function horsegpt.my_recent_tags() from public, anon;
grant execute on function horsegpt.my_recent_tags() to authenticated;

CREATE OR REPLACE FUNCTION "horsegpt"."social_posts"("p_scope" "text", "p_before" timestamp with time zone DEFAULT NULL::timestamp with time zone, "p_limit" integer DEFAULT 20, "p_post" "uuid" DEFAULT NULL::"uuid", "p_author" "uuid" DEFAULT NULL::"uuid") RETURNS TABLE("id" "uuid", "author" "uuid", "author_name" "text", "author_member_no" bigint, "mine" boolean, "body" "text", "media" "text"[], "audience" "text", "team_profile_id" "uuid", "team_name" "text", "share_kind" "text", "share_ref" "uuid", "share_snapshot" "jsonb", "created_at" timestamp with time zone, "comments" integer, "reactions" "jsonb", "my_reaction" "text", "tags" "jsonb", "reason" "text", "hidden" boolean, "hidden_reason" "text")
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
  with me as (select (select auth.uid()) as id)
  select p.id, p.author, coalesce(horsegpt.display_name(p.author), 'Member'), horsegpt.member_no_of(p.author),
         p.author = me.id, p.body, p.media, p.audience, p.team_profile_id,
         (select tp.name from horsegpt.profiles tp where tp.id = p.team_profile_id and horsegpt.social_page_visible(tp.id)),
         p.share_kind, p.share_ref, p.share_snapshot, p.created_at,
         (select count(*)::int from horsegpt.post_comments c where c.post_id = p.id
            and (c.author = me.id or (c.hidden_at is null and horsegpt.account_active(c.author) and not horsegpt.blocked_either(c.author)))),
         coalesce((select jsonb_object_agg(x.kind, x.n) from (
                     select r.kind, count(*)::int n from horsegpt.post_reactions r
                     where r.post_id = p.id and not horsegpt.blocked_by_me(r.user_id) group by r.kind) x), '{}'::jsonb),
         (select r.kind from horsegpt.post_reactions r where r.post_id = p.id and r.user_id = me.id),
         coalesce((select jsonb_agg(t.tag order by t.ord) from (
            select 1 as ord, jsonb_build_object('kind', 'animal', 'id', an.id, 'name',
                     case when an.barn_name is not null and an.barn_name <> an.name then an.name || ' (' || an.barn_name || ')' else an.name end) as tag
              from horsegpt.post_tags pt join horsegpt.animals an on an.id = pt.tag_id
              where pt.post_id = p.id and pt.tag_kind = 'animal' and horsegpt.social_animal_visible(an.id)
            union all
            select 2, jsonb_build_object('kind', 'profile', 'id', pr.id, 'name', pr.name, 'slug', pr.slug)
              from horsegpt.post_tags pt join horsegpt.profiles pr on pr.id = pt.tag_id
              where pt.post_id = p.id and pt.tag_kind = 'profile' and horsegpt.social_page_visible(pr.id)
            union all
            select 3, jsonb_build_object('kind', 'member', 'id', pt.tag_id, 'name', horsegpt.display_name(pt.tag_id),
                                         'member_no', horsegpt.member_no_of(pt.tag_id))
              from horsegpt.post_tags pt
              where pt.post_id = p.id and pt.tag_kind = 'member' and horsegpt.account_active(pt.tag_id)
                and not horsegpt.blocked_either(pt.tag_id)
                and (not horsegpt.is_minor_account(pt.tag_id) or horsegpt.is_connected(me.id, pt.tag_id))
            union all
            select 4, jsonb_build_object('kind', 'event', 'id', ev.id, 'name', ev.name, 'slug', ev.slug)
              from horsegpt.post_tags pt join horsegpt.events ev on ev.id = pt.tag_id
              where pt.post_id = p.id and pt.tag_kind = 'event') t), '[]'::jsonb),
         case when p_scope <> 'following' or p.author = me.id then null
              when horsegpt.follows_member(me.id, p.author) then 'You follow ' || coalesce(horsegpt.display_name(p.author), 'this member')
              when p.audience = 'team' and horsegpt.is_team_member(p.team_profile_id) then 'Your farm team'
              else (select 'You follow ' || pr.name from horsegpt.post_tags pt
                      join horsegpt.follows f on f.follower = me.id and f.target_kind = pt.tag_kind and f.target_id = pt.tag_id
                      join horsegpt.profiles pr on pr.id = pt.tag_id
                    where pt.post_id = p.id and pt.tag_kind = 'profile' limit 1) end,
         p.hidden_at is not null,
         case when p.hidden_at is not null then horsegpt.social_hidden_reason('post', p.id, p.author) end
  from horsegpt.posts p, me
  where horsegpt.is_member()
    and horsegpt.post_visible(p.author, p.audience, p.team_profile_id, p.hidden_at)
    and (p.audience <> 'followers' or p.author = me.id or not horsegpt.circle_hidden_from(p.author))
    and p.created_at < coalesce(p_before, 'infinity'::timestamptz)
    and case p_scope
      when 'post' then p.id = p_post
      -- Posts tagged with a horse (p_post carries the horse id), minus the ones its owner hid from the horse page.
      when 'animal' then p.hidden_at is null
           and exists (select 1 from horsegpt.post_tags t where t.post_id = p.id and t.tag_kind = 'animal' and t.tag_id = p_post)
           and not exists (select 1 from horsegpt.post_tag_hides h where h.post_id = p.id and h.animal_id = p_post)
      when 'author' then p.author = p_author and (p.hidden_at is null or p.author = me.id)
      when 'everyone' then (p.hidden_at is null or p.author = me.id)
      when 'following' then (p.hidden_at is null or p.author = me.id)
           and (p.author = me.id
                or exists (select 1 from horsegpt.follows f where f.follower = me.id
                           and f.target_kind = 'member' and f.target_id = p.author)
                or exists (select 1 from horsegpt.post_tags t join horsegpt.follows f
                             on f.follower = me.id and f.target_kind = t.tag_kind and f.target_id = t.tag_id
                           where t.post_id = p.id and t.tag_kind in ('profile', 'animal'))
                or (p.audience = 'team' and horsegpt.is_team_member(p.team_profile_id)))
      else false end
    and (p_scope in ('post', 'author', 'animal')
         or (not exists (select 1 from horsegpt.mutes m where m.muter = me.id and m.target_kind = 'member' and m.target_id = p.author)
             and not exists (select 1 from horsegpt.post_tags t join horsegpt.mutes m
                               on m.muter = me.id and m.target_kind = 'profile' and m.target_id = t.tag_id
                             where t.post_id = p.id and t.tag_kind = 'profile')))
  order by p.created_at desc
  limit greatest(1, least(coalesce(p_limit, 20), 100));
$$;

-- Posts tagged with one horse, for its horse page (same columns as social_posts).
create function horsegpt.social_animal_posts(p_animal uuid, p_before timestamptz default null, p_limit integer default 20)
  RETURNS TABLE("id" "uuid", "author" "uuid", "author_name" "text", "author_member_no" bigint, "mine" boolean, "body" "text", "media" "text"[], "audience" "text", "team_profile_id" "uuid", "team_name" "text", "share_kind" "text", "share_ref" "uuid", "share_snapshot" "jsonb", "created_at" timestamp with time zone, "comments" integer, "reactions" "jsonb", "my_reaction" "text", "tags" "jsonb", "reason" "text", "hidden" boolean, "hidden_reason" "text")
  language sql stable security invoker set search_path = '' as $$
  select * from horsegpt.social_posts('animal', p_before, p_limit, p_animal, null);
$$;
alter function horsegpt.social_animal_posts(uuid, timestamptz, integer) owner to postgres;
revoke all on function horsegpt.social_animal_posts(uuid, timestamptz, integer) from public, anon;
grant execute on function horsegpt.social_animal_posts(uuid, timestamptz, integer) to authenticated;
