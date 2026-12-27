-- A photo opens for the people who can open what it is on: a member, a horse, a page, a fundraiser, a horse looking
-- for a home, an event, or a missing-horse post. The member who added it always keeps it. Adds a stricter rule beside
-- the one that is there, changes no saved row and moves no file.
create index if not exists accounts_photo_idx on horsegpt.accounts (photo_path) where photo_path is not null;
create index if not exists animals_photo_idx on horsegpt.animals (photo_path) where photo_path is not null;
create index if not exists animal_photos_path_idx on horsegpt.animal_photos (path);
create index if not exists profiles_photo_idx on horsegpt.profiles (photo_path) where photo_path is not null;
create index if not exists fundraisers_photo_idx on horsegpt.fundraisers (photo_path) where photo_path is not null;
create index if not exists rehoming_photo_idx on horsegpt.rehoming_listings (photo_path) where photo_path is not null;
create index if not exists events_flyer_idx on horsegpt.events (flyer_path) where flyer_path is not null;
create index if not exists events_map_idx on horsegpt.events (venue_map_path) where venue_map_path is not null;

-- A member's own picture, by the same choice that shows it on their page.
create or replace function horsegpt.photo_on_member(p_name text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from horsegpt.accounts a, lateral horsegpt.member_card(a.user_id) c
                  where a.photo_path = p_name and a.user_id::text = split_part(p_name, '/', 1)
                    and c.photo_path = p_name and not horsegpt.blocked_by_me(a.user_id));
$$;

-- Runs as the person asking, so each table's own read rules decide.
create or replace function horsegpt.photo_open(p_name text)
returns boolean language sql stable security invoker set search_path = '' as $$
  select split_part(coalesce(p_name, ''), '/', 1) = (select auth.uid())::text
      or horsegpt.photo_on_member(p_name)
      or exists (select 1 from horsegpt.animals a where a.photo_path = p_name)
      or exists (select 1 from horsegpt.animal_photos p where p.path = p_name)
      or exists (select 1 from horsegpt.profiles p where p.photo_path = p_name)
      or exists (select 1 from horsegpt.fundraisers f where f.photo_path = p_name)
      or exists (select 1 from horsegpt.rehoming_listings r where r.photo_path = p_name)
      or exists (select 1 from horsegpt.events e where e.flyer_path = p_name)
      or exists (select 1 from horsegpt.events e where e.venue_map_path = p_name)
      or exists (select 1 from horsegpt.event_sponsors s where s.logo_path = p_name)
      or exists (select 1 from horsegpt.horse_alerts_open() x where x.photo = p_name);
$$;

-- A photo already on an event I run, so its flyer, map or logo can be used on the next one.
create or replace function horsegpt.photo_on_my_event(p_name text)
returns boolean language sql stable security invoker set search_path = '' as $$
  select exists (select 1 from horsegpt.events e where p_name in (e.flyer_path, e.venue_map_path) and horsegpt.can_run_event(e.id))
      or exists (select 1 from horsegpt.event_sponsors s where s.logo_path = p_name and horsegpt.can_run_event(s.event_id));
$$;

-- A record takes a photo from the folder of the member who is adding it; an event also takes one from another event
-- they run. Horses, galleries and accounts have a check for this already. The arguments are the columns to look at.
create or replace function horsegpt.photo_may_attach()
returns trigger language plpgsql security invoker set search_path = '' as $$
declare v_me text := (select auth.uid())::text; v_col text; v_new text; v_old text;
begin
  if v_me is null then return new; end if;
  foreach v_col in array tg_argv loop
    v_new := to_jsonb(new) ->> v_col;
    v_old := case when tg_op = 'UPDATE' then to_jsonb(old) ->> v_col end;
    if v_new is distinct from v_old and v_new ~* '^[0-9a-f-]{36}/' and split_part(v_new, '/', 1) <> v_me
       and not (tg_table_name in ('events', 'event_sponsors') and horsegpt.photo_on_my_event(v_new)) then
      raise exception 'HG_NOT_YOURS: add the photo from your own phone or computer' using errcode = '42501';
    end if;
  end loop;
  return new;
end $$;
-- After, so the page's own check on its owner's folder still answers first. The others must stay before: an event may
-- not find the photo on itself.
create trigger profiles_photo_attach after insert or update of photo_path on horsegpt.profiles for each row execute function horsegpt.photo_may_attach('photo_path');
create trigger fundraisers_photo_attach before insert or update of photo_path on horsegpt.fundraisers for each row execute function horsegpt.photo_may_attach('photo_path');
create trigger rehoming_photo_attach before insert or update of photo_path on horsegpt.rehoming_listings for each row execute function horsegpt.photo_may_attach('photo_path');
create trigger events_photo_attach before insert or update of flyer_path, venue_map_path on horsegpt.events for each row execute function horsegpt.photo_may_attach('flyer_path', 'venue_map_path');
create trigger event_sponsors_photo_attach before insert or update of logo_path on horsegpt.event_sponsors for each row execute function horsegpt.photo_may_attach('logo_path');

create policy horsegpt_photos_follow_record on storage.objects as restrictive for select to authenticated using (bucket_id <> 'photos' or horsegpt.photo_open(name));

revoke all on function horsegpt.photo_on_member(text), horsegpt.photo_open(text), horsegpt.photo_on_my_event(text), horsegpt.photo_may_attach() from public, anon;
grant execute on function horsegpt.photo_on_member(text), horsegpt.photo_open(text), horsegpt.photo_on_my_event(text) to authenticated, service_role;
