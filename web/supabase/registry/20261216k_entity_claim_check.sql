-- HorseGPT: proof check for "Claim this page" on horse and person pages (yalls-backend, 2026-12-16).
-- The app sends the member's VERIFIED phone / confirmed email (read from sign-in, never typed). This answers only
-- yes/no + how many contacts are on file. It never returns a phone number, email or address.
-- Contacts on file today: people named at a business in raw.business_people, with that business's phones/emails
-- from raw.businesses. (PARK: add the rider contact list once it is loaded; same table, source 'contact_list'.)
-- UNDO: drop function if exists public.horsegpt_entity_claim_check(text,text,text,text,text,text[]);
--       drop table if exists horsegpt_read.claim_contacts;
set statement_timeout = 0;
begin;
create table if not exists horsegpt_read.claim_contacts (
  name_norm text not null, state text, phone10 text, email text, source text not null, source_ref text);
revoke all on horsegpt_read.claim_contacts from anon, authenticated;
delete from horsegpt_read.claim_contacts where source = 'business_people';
insert into horsegpt_read.claim_contacts (name_norm, state, phone10, email, source, source_ref)
select distinct horsegpt_read.ent_norm(bp.person_name), nullif(upper(btrim(b.state)), ''),
       case when length(regexp_replace(v, '\D', '', 'g')) >= 10 and v !~ '@' then right(regexp_replace(v, '\D', '', 'g'), 10) end,
       case when v ~ '^[^@\s]+@[^@\s]+\.[a-z]{2,}$' then lower(v) end,
       'business_people', bp.business_source_id
from raw.business_people bp
join raw.businesses b on b.source_id = bp.business_source_id
cross join lateral unnest(regexp_split_to_array(lower(coalesce(b.phones, '') || ';' || coalesce(b.emails, '')), '\s*[;,|\n]\s*')) v
where bp.person_name is not null and horsegpt_read.ent_norm(bp.person_name) is not null and btrim(v) <> ''
  and (length(regexp_replace(v, '\D', '', 'g')) >= 10 or v ~ '@');
delete from horsegpt_read.claim_contacts where phone10 is null and email is null;
create index if not exists claim_contacts_name_idx on horsegpt_read.claim_contacts (name_norm);

create or replace function public.horsegpt_entity_claim_check(p_key text, p_kind text, p_slug text, p_phone text, p_email text,
  p_person_slugs text[] default '{}')
returns table(name text, phone_matched boolean, email_matched boolean, contacts_on_file int, record_role text)
language plpgsql stable security definer set search_path to '' as $f$
declare v_name text; v_state text; v_names text[]; ph text := nullif(right(regexp_replace(coalesce(p_phone, ''), '\D', '', 'g'), 10), '');
        em text := nullif(lower(btrim(coalesce(p_email, ''))), ''); v_role text;
begin
  if not horsegpt_read.ok(p_key) then raise exception 'not allowed' using errcode = '42501'; end if;
  if length(coalesce(ph, '')) < 10 then ph := null; end if;
  if p_kind = 'person' then
    select p.name, p.state, array[p.name_norm] into v_name, v_state, v_names from horsegpt_read.ent_person p where p.slug = p_slug;
  elsif p_kind = 'horse' then
    select h.name into v_name from horsegpt_read.ent_horse h where h.slug = p_slug;
    select array_agg(distinct p.name_norm) into v_names from horsegpt_read.ent_horse_person l
      join horsegpt_read.ent_person p on p.slug = l.person_slug
     where l.horse_slug = p_slug and l.role in ('owner', 'breeder', 'stallion_owner');
    select l.role into v_role from horsegpt_read.ent_horse_person l
     where l.horse_slug = p_slug and l.person_slug = any(coalesce(p_person_slugs, '{}'))
     order by case l.role when 'owner' then 1 when 'stallion_owner' then 2 when 'breeder' then 3 else 4 end limit 1;
  else
    raise exception 'bad kind' using errcode = '22023';
  end if;
  if v_name is null then return; end if;
  return query
  select v_name,
         coalesce(bool_or(c.phone10 = ph), false),
         coalesce(bool_or(c.email = em), false),
         count(distinct coalesce(c.phone10, c.email))::int,
         v_role
  from horsegpt_read.claim_contacts c
  where c.name_norm = any(coalesce(v_names, '{}'))
    and (v_state is null or c.state is null or c.state = v_state);
end $f$;
revoke all on function public.horsegpt_entity_claim_check(text,text,text,text,text,text[]) from public;
grant execute on function public.horsegpt_entity_claim_check(text,text,text,text,text,text[]) to anon, authenticated;
commit;
select source, count(*), count(phone10) phones, count(email) emails, count(distinct name_norm) people from horsegpt_read.claim_contacts group by 1;
