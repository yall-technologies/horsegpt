-- Corral W38 (Phase 3 Track A), S22 + S28 actor part: pages plus and acting as a page.
--   page_buttons (a page's action buttons: call, text, email, website, book, shop, message, directions, donate),
--   recommendations (members say yes or no with a few words; the page's managers can hide one), bulletin_posts
--   (the page's notice board, pinned and with an end date), and posts.actor_page_id / post_comments.actor_page_id
--   so a page's owner or page admins post and comment as the page. The verified mark reads profiles.verified_at.
-- Additive only. Undo: supabase/undo/UNDO_20261219112200_*.sql.

create function horsegpt.page_manager(p_profile uuid) returns boolean
  language sql stable security definer set search_path = '' as $$
  select horsegpt.is_member() and (
    exists (select 1 from horsegpt.profiles p where p.id = p_profile and p.owner_id = (select auth.uid()))
    or exists (select 1 from horsegpt.org_members m where m.profile_id = p_profile and m.user_id = (select auth.uid())
               and m.status = 'active' and m.role = 'admin'));
$$;
alter function horsegpt.page_manager(uuid) owner to postgres;
grant execute on function horsegpt.page_manager(uuid) to authenticated;

create table horsegpt.page_buttons (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references horsegpt.profiles (id) on delete cascade,
  position integer not null default 1,
  kind text not null check (kind in ('call', 'text', 'email', 'website', 'book', 'shop', 'message', 'directions', 'donate')),
  label text not null check (char_length(btrim(label)) between 1 and 40),
  target text check (char_length(target) <= 400)
);
create table horsegpt.recommendations (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references horsegpt.profiles (id) on delete cascade,
  author uuid not null default auth.uid() references auth.users (id) on delete cascade,
  recommends boolean not null,
  body text check (char_length(body) <= 1000),
  hidden_at timestamptz,
  created_at timestamptz not null default now(),
  unique (profile_id, author)
);
create table horsegpt.bulletin_posts (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references horsegpt.profiles (id) on delete cascade,
  author uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 2 and 120),
  body text check (char_length(body) <= 2000),
  pinned boolean not null default false,
  expires_at timestamptz,
  created_at timestamptz not null default now()
);
alter table horsegpt.page_buttons enable row level security;
alter table horsegpt.recommendations enable row level security;
alter table horsegpt.bulletin_posts enable row level security;
grant select, insert, update, delete on horsegpt.page_buttons, horsegpt.bulletin_posts to authenticated;
grant select, insert, delete on horsegpt.recommendations to authenticated;
grant update (recommends, body, hidden_at) on horsegpt.recommendations to authenticated;

create policy page_buttons_read on horsegpt.page_buttons for select to authenticated using (horsegpt.social_page_visible(profile_id));
create policy page_buttons_manage on horsegpt.page_buttons for all to authenticated using (horsegpt.page_manager(profile_id)) with check (horsegpt.page_manager(profile_id));
create policy bulletin_read on horsegpt.bulletin_posts for select to authenticated
  using (horsegpt.page_manager(profile_id) or (horsegpt.social_page_visible(profile_id) and (expires_at is null or expires_at > now())));
create policy bulletin_manage on horsegpt.bulletin_posts for all to authenticated using (horsegpt.page_manager(profile_id)) with check (horsegpt.page_manager(profile_id));
create policy recommendations_read on horsegpt.recommendations for select to authenticated
  using (author = (select auth.uid()) or horsegpt.page_manager(profile_id)
         or (hidden_at is null and horsegpt.social_page_visible(profile_id) and horsegpt.account_active(author) and not horsegpt.blocked_either(author)));
create policy recommendations_insert on horsegpt.recommendations for insert to authenticated
  with check (author = (select auth.uid()) and horsegpt.is_member() and horsegpt.social_page_visible(profile_id) and not horsegpt.page_manager(profile_id));
create policy recommendations_update on horsegpt.recommendations for update to authenticated
  using (author = (select auth.uid()) or horsegpt.page_manager(profile_id))
  with check (author = (select auth.uid()) or horsegpt.page_manager(profile_id));
create policy recommendations_delete on horsegpt.recommendations for delete to authenticated using (author = (select auth.uid()));

-- The writer edits their words; the page's managers only hide or show.
create function horsegpt.recommendations_rules() returns trigger
  language plpgsql security definer set search_path = '' as $$
begin
  if (select auth.uid()) is null then return new; end if;
  if (new.recommends is distinct from old.recommends or new.body is distinct from old.body) and (select auth.uid()) <> old.author then
    raise exception 'HG_NOT_YOURS: only the writer changes a recommendation' using errcode = '42501';
  end if;
  if new.hidden_at is distinct from old.hidden_at and not horsegpt.page_manager(old.profile_id) then
    raise exception 'HG_NOT_YOURS: only the page''s managers hide a recommendation' using errcode = '42501';
  end if;
  return new;
end;
$$;
alter function horsegpt.recommendations_rules() owner to postgres;
create trigger recommendations_rules before update on horsegpt.recommendations for each row execute function horsegpt.recommendations_rules();

create function horsegpt.page_recommend_score(p_profile uuid) returns table (yes integer, total integer)
  language sql stable security invoker set search_path = '' as $$
  select count(*) filter (where r.recommends)::int, count(*)::int from horsegpt.recommendations r where r.profile_id = p_profile and r.hidden_at is null;
$$;
grant execute on function horsegpt.page_recommend_score(uuid) to authenticated;

-- Acting as a page.
alter table horsegpt.posts add column actor_page_id uuid references horsegpt.profiles (id) on delete set null;
alter table horsegpt.post_comments add column actor_page_id uuid references horsegpt.profiles (id) on delete set null;
grant insert (actor_page_id) on horsegpt.posts to authenticated;
grant insert (actor_page_id) on horsegpt.post_comments to authenticated;
create function horsegpt.actor_page_rule() returns trigger
  language plpgsql security definer set search_path = '' as $$
begin
  if new.actor_page_id is not null and (select auth.uid()) is not null and not horsegpt.page_manager(new.actor_page_id) then
    raise exception 'HG_NOT_YOURS: only the page''s owner or page admins post as the page' using errcode = '42501';
  end if;
  return new;
end;
$$;
alter function horsegpt.actor_page_rule() owner to postgres;
create trigger posts_actor_page before insert on horsegpt.posts for each row execute function horsegpt.actor_page_rule();
create trigger post_comments_actor_page before insert on horsegpt.post_comments for each row execute function horsegpt.actor_page_rule();

-- Which page a post or a comment speaks as (only rows the caller can see).
create function horsegpt.post_actors(p_posts uuid[]) returns table (post_id uuid, page_id uuid, page_name text, page_slug text, verified boolean)
  language sql stable security invoker set search_path = '' as $$
  select p.id, pr.id, pr.name, pr.slug, pr.verified_at is not null
  from horsegpt.posts p join horsegpt.profiles pr on pr.id = p.actor_page_id
  where p.id = any (p_posts);
$$;
grant execute on function horsegpt.post_actors(uuid[]) to authenticated;
create function horsegpt.comment_actors(p_post uuid) returns table (comment_id uuid, page_id uuid, page_name text, page_slug text)
  language sql stable security invoker set search_path = '' as $$
  select c.id, pr.id, pr.name, pr.slug
  from horsegpt.post_comments c join horsegpt.profiles pr on pr.id = c.actor_page_id
  where c.post_id = p_post;
$$;
grant execute on function horsegpt.comment_actors(uuid) to authenticated;
create function horsegpt.my_managed_pages() returns table (id uuid, name text, slug text)
  language sql stable security definer set search_path = '' as $$
  select p.id, p.name, p.slug from horsegpt.profiles p
  where p.hidden_at is null and horsegpt.page_manager(p.id) order by p.name;
$$;
alter function horsegpt.my_managed_pages() owner to postgres;
grant execute on function horsegpt.my_managed_pages() to authenticated;
