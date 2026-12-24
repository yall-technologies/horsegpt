-- A seller can point their ad at the horse page they already proved they own, and buyers see that proof. Additive; changes no ad.
-- Undo: supabase/undo/UNDO_20261224105000_horsegpt_ad_owner_proof.sql
-- The proof is the existing "Claim this page": a match with the registry's phone, email or owner record, or a person's review. Nothing new is asked.
alter table horsegpt.listings add column if not exists owner_page_slug text;
comment on column horsegpt.listings.owner_page_slug is 'The claimed registry horse page the seller says this horse is. It counts only while the seller holds that page as owner; see listing_owner_proof.';

-- Only the seller, only for a horse, only a page they hold as owner. Empty takes the proof off.
create or replace function horsegpt.listing_owner_page_set(p_listing uuid, p_slug text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); v_slug text := nullif(btrim(coalesce(p_slug, '')), '');
begin
  if v_slug is not null and not exists (select 1 from horsegpt.registry_links k
      where k.kind = 'horse' and k.slug = v_slug and k.user_id = v_me and k.status = 'active' and k.role = 'owner') then
    raise exception 'HG_NOT_OWNER: claim the horse''s page as its owner first' using errcode = '42501';
  end if;
  update horsegpt.listings set owner_page_slug = v_slug
   where id = p_listing and seller_id = v_me and kind in ('horse_sale', 'horse_lease', 'horse_share', 'rehome', 'stallion_service');
  if not found then raise exception 'HG_NOT_FOUND: no such ad' using errcode = '22023'; end if;
end $$;

-- What a buyer sees. No row: not proved, or the seller no longer holds the page. A page can be claimed as owner by someone the records
-- only name as breeder, so that is told apart: a breeder may have sold the horse long ago.
create or replace function horsegpt.listing_owner_proof(p_listing uuid)
returns table (slug text, page_name text, proof_kind text) language sql stable security definer set search_path = '' as $$
  select k.slug, k.page_name,
         case when c.proof_kind = 'record_match' and c.proof_note like '%horse''s breeder%' then 'breeder_match' else coalesce(c.proof_kind, 'review') end
    from horsegpt.listings l
    join horsegpt.registry_links k on k.kind = 'horse' and k.slug = l.owner_page_slug and k.user_id = l.seller_id and k.status = 'active' and k.role = 'owner'
    left join horsegpt.registry_claims c on c.id = k.claim_id
   where l.id = p_listing and horsegpt.can_view_listing(p_listing)
   limit 1;
$$;

-- Proof for one horse can't be carried to another: a new horse or a new title takes it off, and the seller adds it again.
create or replace function horsegpt.reset_owner_page()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.owner_page_slug is not null and new.owner_page_slug is not distinct from old.owner_page_slug
     and (new.title, new.animal_id, new.registry_horse_id, new.kind) is distinct from (old.title, old.animal_id, old.registry_horse_id, old.kind) then
    new.owner_page_slug := null;
  end if;
  return new;
end $$;
drop trigger if exists listings_owner_page_reset on horsegpt.listings;
create trigger listings_owner_page_reset before update of title, animal_id, registry_horse_id, kind on horsegpt.listings
  for each row execute function horsegpt.reset_owner_page();

revoke all on function horsegpt.reset_owner_page(), horsegpt.listing_owner_page_set(uuid, text), horsegpt.listing_owner_proof(uuid) from public, anon, authenticated;
grant execute on function horsegpt.listing_owner_page_set(uuid, text), horsegpt.listing_owner_proof(uuid) to authenticated;
