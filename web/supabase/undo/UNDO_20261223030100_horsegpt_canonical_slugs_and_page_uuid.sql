-- Undo for 20261223030100_horsegpt_canonical_slugs_and_page_uuid.sql
drop function if exists horsegpt.resolve_uuid_permalink(uuid);
drop function if exists horsegpt.resolve_canonical_slug(text, text);
drop table if exists core.slug_history;

-- Restore prior horsegpt.horsepages_publish definition from 20261221010400_horsegpt_lane1_pages.sql
create or replace function horsegpt.horsepages_publish(p_title text, p_kind text, p_town text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := (select auth.uid()); v_id uuid;
begin
  if v_uid is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  insert into horsegpt.horsepages_listings (owner_id, entity_uuid, title, kind, claim_status, town)
  values (v_uid, v_uid, btrim(p_title), coalesce(p_kind, 'business'), 'claimed', nullif(btrim(coalesce(p_town, '')), ''))
  returning id into v_id;
  return v_id;
end $$;
