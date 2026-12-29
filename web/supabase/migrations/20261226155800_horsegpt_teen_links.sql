-- A link never carries the name of a page, event, course, lesson or listing that belongs to a member aged 13 to 17: the database gives it a
-- random one, whichever screen or tool made it. When a page or horse moves to such a member, its named short addresses stop opening anything.
-- Links of adults stay as they are. The same is done for what a member already has when their age is set or corrected to under 18, and, in the
-- last part, for what such members have on the day this runs (no page on Dec 29 2026). An old named link then opens nothing.
-- Undo: web/supabase/undo/UNDO_20261226155800_horsegpt_teen_links.sql

create or replace function horsegpt.random_link(p_slug text)
returns boolean language sql immutable set search_path = '' as $$
  select coalesce(p_slug ~ '^(rider|page|biz|event|course|lesson)-[0-9a-f]{12}$', false);
$$;
-- First word: the column that leads to the owner: the member, a lesson's course or the register's row. Second: what the random link starts with.
-- A link that is already random stays, so an edit never breaks it.
create or replace function horsegpt.teen_link_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_id uuid := (to_jsonb(new) ->> tg_argv[0])::uuid;
begin
  if horsegpt.random_link(new.slug) then return new; end if;
  if tg_argv[0] = 'course_id' then select c.author_id into v_id from horsegpt.learn_courses c where c.id = v_id;
  elsif tg_argv[0] = 'thing_uuid' then select t.owner_user_id into v_id from ident.things t where t.thing_uuid = v_id; end if;
  if horsegpt.is_minor_account(v_id) then
    if tg_op = 'UPDATE' and horsegpt.random_link(old.slug) then new.slug := old.slug;
    else new.slug := tg_argv[1] || '-' || encode(extensions.gen_random_bytes(6), 'hex'); end if;
  end if;
  return new;
end $$;

-- Closes every named short address that leads to this page, horse or listing, those of copies put together with it too. A closed one gets the
-- same empty owner as one that staff take away: it stays in the book, opens nothing and can't be picked again. A listing has no other link of
-- its own, so it gets a random address in place of the one closed.
create or replace function core.named_addresses_close(p_thing uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_all uuid[]; v_named text;
begin
  with recursive same (id) as (
    select p_thing
    union
    select x.id from same s cross join lateral (
      select t.thing_uuid as id from ident.things t where t.merged_into = s.id
      union all
      select c.thing_uuid from ident.things k join horsegpt.horse_merges m on m.kept_id::text = k.home_key and m.undone_at is null
        join ident.things c on c.home_table = k.home_table and c.home_key = m.copy_id::text
       where k.thing_uuid = s.id and k.home_table = 'horsegpt.animals') x)
  select array_agg(s.id) into v_all from same s;
  select h.namespace into v_named from core.slug_history h join ident.things t on t.thing_uuid = h.thing_uuid
   where h.thing_uuid = p_thing and h.is_current and not horsegpt.random_link(h.slug) and t.home_table = 'horsegpt.horsepages_listings';
  update core.slug_history h set thing_uuid = '00000000-0000-0000-0000-000000000000', is_current = false
   where h.thing_uuid = any (v_all) and not horsegpt.random_link(h.slug);
  if v_named is not null then
    insert into core.slug_history (thing_uuid, namespace, slug, is_current)
    values (p_thing, v_named, 'page-' || encode(extensions.gen_random_bytes(6), 'hex'), true);
  end if;
end $$;
create or replace function core.teen_owner_changed()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if horsegpt.is_minor_account(new.owner_user_id) then perform core.named_addresses_close(new.thing_uuid); end if;
  return null;
end $$;

-- Gives everything one member under 18 already has a random link. Saving a named link again is enough: the rule above swaps it.
create or replace function horsegpt.teen_links_fix(p_member uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not horsegpt.is_minor_account(p_member) then return; end if;
  update horsegpt.profiles p set slug = p.slug where p.owner_id = p_member and not p.is_minor and not horsegpt.random_link(p.slug);
  update horsegpt.events e set slug = e.slug where e.owner_id = p_member and not horsegpt.random_link(e.slug);
  update horsegpt.learn_courses c set slug = c.slug where c.author_id = p_member and not horsegpt.random_link(c.slug);
  update horsegpt.learn_lessons l set slug = l.slug from horsegpt.learn_courses c
   where c.id = l.course_id and c.author_id = p_member and not horsegpt.random_link(l.slug);
  perform core.named_addresses_close(t.thing_uuid) from ident.things t where t.owner_user_id = p_member;
end $$;
create or replace function horsegpt.teen_age_changed()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform horsegpt.teen_links_fix(new.user_id);
  return null;
end $$;
revoke all on function horsegpt.random_link(text), horsegpt.teen_link_guard(), core.named_addresses_close(uuid), core.teen_owner_changed(),
  horsegpt.teen_links_fix(uuid), horsegpt.teen_age_changed() from public, anon, authenticated;

-- A child's own rider page (is_minor) already has its own rule for its link. "zz" runs these after the rules that build a link from a title.
create trigger zz_teen_link before insert or update of slug, owner_id, is_minor on horsegpt.profiles
  for each row when (not new.is_minor) execute function horsegpt.teen_link_guard('owner_id', 'page');
create trigger zz_teen_link before insert or update of slug on horsegpt.events
  for each row execute function horsegpt.teen_link_guard('owner_id', 'event');
create trigger zz_teen_link before insert or update of slug on horsegpt.learn_courses
  for each row execute function horsegpt.teen_link_guard('author_id', 'course');
-- Every update, not only of the link: learn_lesson_guard builds a new link when only the title changes.
create trigger zz_teen_link before insert or update on horsegpt.learn_lessons
  for each row execute function horsegpt.teen_link_guard('course_id', 'lesson');
create trigger zz_teen_link before insert or update of slug on core.slug_history
  for each row execute function horsegpt.teen_link_guard('thing_uuid', 'page');
create trigger teen_owner_changed after update of owner_user_id on ident.things
  for each row when (new.owner_user_id is distinct from old.owner_user_id) execute function core.teen_owner_changed();
create trigger zz_teen_age_changed after update on horsegpt.accounts
  for each row when ((new.adult_on, new.age_group, new.is_18_plus) is distinct from (old.adult_on, old.age_group, old.is_18_plus))
  execute function horsegpt.teen_age_changed();

do $$
begin
  perform horsegpt.teen_links_fix(a.user_id) from horsegpt.accounts a where horsegpt.is_minor_account(a.user_id);
end $$;
