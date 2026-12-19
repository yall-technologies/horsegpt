-- My Horses (StableBook) change file: the Photos and video tab (spec S23; build package W12). Photos go to the
-- member's own folder in the "photos" bucket (members can see photos, as today); videos to their own folder in
-- "records", which a new read rule opens to whoever can see the horse. Anyone who can add records can add media;
-- the cover photo needs Can edit; the person who added it or an editor can take it down (kept, hidden).
-- Undo: undo/UNDO_20261219147000_horsegpt_my_horses_media.sql. Touches horsegpt and one storage read rule only.

insert into horsegpt.system_settings
  (key, value, is_public, owner_only, description, value_kind, min_value, max_value, nullable, label, category, unit) values
  ('horse_video_max_mb', '200'::jsonb, false, true, 'Largest horse video a member can add.', 'integer', 10, 500, false, 'Horse video size', 'My Horses', 'MB'),
  ('horse_media_page', '60'::jsonb, false, true, 'Photos and videos shown at once on a horse.', 'integer', 12, 500, false, 'Horse media per page', 'My Horses', 'items')
on conflict (key) do nothing;

create table if not exists horsegpt.horse_media (
  id uuid primary key default gen_random_uuid(),
  animal_id uuid not null references horsegpt.animals (id) on delete cascade,
  kind text not null check (kind in ('photo', 'video')),
  bucket text not null check (bucket in ('photos', 'records')),
  path text not null unique check (char_length(path) between 10 and 300),
  seconds integer check (seconds is null or seconds between 0 and 86400),
  caption text check (caption is null or char_length(caption) <= 200),
  state text not null default 'ready' check (state in ('ready', 'processing', 'failed')),
  added_by uuid not null default auth.uid(),
  created_at timestamptz not null default now(),
  hidden_at timestamptz,
  check ((kind = 'photo' and bucket = 'photos') or (kind = 'video' and bucket = 'records'))
);
create index if not exists horse_media_animal_idx on horsegpt.horse_media (animal_id, created_at desc) where hidden_at is null;
create index if not exists horse_media_added_by_idx on horsegpt.horse_media (added_by);
alter table horsegpt.horse_media enable row level security;
create policy horse_media_read on horsegpt.horse_media for select to authenticated
  using (hidden_at is null and horsegpt.can_view_animal(animal_id));
grant select on horsegpt.horse_media to authenticated;

-- Videos in "records": whoever can see the horse can play them.
create policy "horsegpt_horse_media_records_select" on storage.objects as permissive for select to authenticated
  using (bucket_id = 'records' and exists (select 1 from horsegpt.horse_media m
    where m.bucket = 'records' and m.path = name and m.hidden_at is null and horsegpt.can_view_animal(m.animal_id)));

create function horsegpt.horse_media_add(p_animal uuid, p_kind text, p_path text, p_seconds integer, p_caption text) returns uuid
  language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); v_id uuid;
begin
  if v_me is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  if not horsegpt.can_add_animal_records(p_animal) then raise exception 'HG_NOT_EDITOR' using errcode = '42501'; end if;
  if p_kind not in ('photo', 'video') or p_path is null or left(p_path, char_length(v_me::text) + 8) <> v_me::text || '/horses/' then
    raise exception 'HG_BAD_MEDIA' using errcode = '22023';
  end if;
  insert into horsegpt.horse_media (animal_id, kind, bucket, path, seconds, caption, added_by)
  values (p_animal, p_kind, case p_kind when 'photo' then 'photos' else 'records' end, p_path, p_seconds, nullif(btrim(coalesce(p_caption, '')), ''), v_me)
  returning id into v_id;
  return v_id;
end $$;
alter function horsegpt.horse_media_add(uuid, text, text, integer, text) owner to postgres;
revoke all on function horsegpt.horse_media_add(uuid, text, text, integer, text) from public, anon;
grant execute on function horsegpt.horse_media_add(uuid, text, text, integer, text) to authenticated;

-- Make a photo the cover (Can edit), or take a photo or video down (who added it, or Can edit). Down = hidden, kept.
-- The cover must sit in the owner's own folder (animals_photo_own_folder): a photo someone else added is copied there
-- by the server first and passed as p_cover_path, which must exist in the photos bucket.
create function horsegpt.horse_media_set(p_media uuid, p_do text, p_cover_path text default null) returns void
  language plpgsql security definer set search_path = '' as $$
declare m horsegpt.horse_media; v_owner uuid; v_path text;
begin
  select * into m from horsegpt.horse_media x where x.id = p_media and x.hidden_at is null;
  if not found then raise exception 'HG_NOT_FOUND' using errcode = '22023'; end if;
  if p_do = 'cover' then
    if m.kind <> 'photo' or not horsegpt.can_edit_animal(m.animal_id) then raise exception 'HG_NOT_EDITOR' using errcode = '42501'; end if;
    select a.owner_id into v_owner from horsegpt.animals a where a.id = m.animal_id;
    v_path := case when v_owner is null or left(m.path, char_length(v_owner::text) + 1) = v_owner::text || '/' then m.path else p_cover_path end;
    if v_path is null or (v_owner is not null and left(v_path, char_length(v_owner::text) + 8) <> v_owner::text || '/horses/')
       or not exists (select 1 from storage.objects o where o.bucket_id = 'photos' and o.name = v_path) then
      raise exception 'HG_COPY_FIRST' using errcode = '22023';
    end if;
    update horsegpt.animals set photo_path = v_path where id = m.animal_id;
  elsif p_do = 'remove' then
    if m.added_by is distinct from (select auth.uid()) and not horsegpt.can_edit_animal(m.animal_id) then raise exception 'HG_NOT_EDITOR' using errcode = '42501'; end if;
    update horsegpt.horse_media set hidden_at = now() where id = m.id;
  else
    raise exception 'HG_BAD_MEDIA' using errcode = '22023';
  end if;
end $$;
alter function horsegpt.horse_media_set(uuid, text, text) owner to postgres;
revoke all on function horsegpt.horse_media_set(uuid, text, text) from public, anon;
grant execute on function horsegpt.horse_media_set(uuid, text, text) to authenticated;
