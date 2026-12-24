-- A buyer standing by the horse can check that its microchip is the one on file for the ad. The number itself is never shown. Additive.
-- Undo: supabase/undo/UNDO_20261224103000_horsegpt_ad_chip_match.sql
create or replace function horsegpt.listing_has_chip(p_listing uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select horsegpt.can_view_listing(p_listing) and exists (
    select 1 from horsegpt.listings l join horsegpt_lockbox.animal_identifiers i on i.animal_id = l.animal_id and i.kind = 'microchip'
     where l.id = p_listing);
$$;

-- match: the ad's horse. other: a different horse on HorseGPT. no_match: neither. Only a whole chip number (9 to 15 letters or digits) is compared.
create or replace function horsegpt.listing_chip_check(p_listing uuid, p_chip text)
returns text language plpgsql stable security definer set search_path = '' as $$
declare v_chip text := upper(regexp_replace(coalesce(p_chip, ''), '[^A-Za-z0-9]', '', 'g')); v_animal uuid;
begin
  if not horsegpt.can_view_listing(p_listing) then raise exception 'HG_NOT_FOUND: this ad is not open' using errcode = '22023'; end if;
  if char_length(v_chip) not between 9 and 15 then raise exception 'HG_BAD_CHIP: type the whole chip number' using errcode = '22023'; end if;
  select animal_id into v_animal from horsegpt.listings where id = p_listing;
  if exists (select 1 from horsegpt_lockbox.animal_identifiers where kind = 'microchip' and value_norm = v_chip and animal_id = v_animal) then return 'match'; end if;
  if exists (select 1 from horsegpt_lockbox.animal_identifiers where kind = 'microchip' and value_norm = v_chip) then return 'other'; end if;
  return 'no_match';
end $$;
revoke all on function horsegpt.listing_has_chip(uuid) from public, anon;
revoke all on function horsegpt.listing_chip_check(uuid, text) from public, anon;
grant execute on function horsegpt.listing_has_chip(uuid), horsegpt.listing_chip_check(uuid, text) to authenticated;
