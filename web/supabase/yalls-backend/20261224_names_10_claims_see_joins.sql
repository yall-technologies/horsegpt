-- Name cleanup, part 10: "Claim this page" looks through the joins. A horse listed under a person's other name now counts as theirs, and a
-- contact on file under any of a person's joined names counts for their page. Each name is still matched in its own state.
-- Still answers only yes or no and a count, never a phone number or an email. Undo: UNDO_20261224_names_10_claims_see_joins.sql.
create or replace function public.horsegpt_entity_claim_check(p_key text, p_kind text, p_slug text, p_phone text, p_email text,
  p_person_slugs text[] default '{}')
returns table(name text, phone_matched boolean, email_matched boolean, contacts_on_file int, record_role text)
language plpgsql stable security definer set search_path to '' as $f$
declare v_name text; v_pages text[]; ph text := nullif(right(regexp_replace(coalesce(p_phone, ''), '\D', '', 'g'), 10), '');
        em text := nullif(lower(btrim(coalesce(p_email, ''))), ''); v_role text;
begin
  if not horsegpt_read.ok(p_key) then raise exception 'not allowed' using errcode = '42501'; end if;
  if length(coalesce(ph, '')) < 10 then ph := null; end if;
  if p_kind = 'person' then
    select p.name, horsegpt_read.names_group(p.slug) into v_name, v_pages from horsegpt_read.ent_person p where p.slug = p_slug;
  elsif p_kind = 'horse' then
    select h.name into v_name from horsegpt_read.ent_horse h where h.slug = p_slug;
    select array_agg(distinct g) into v_pages from horsegpt_read.ent_horse_person l, unnest(horsegpt_read.names_group(l.person_slug)) g
     where l.horse_slug = p_slug and l.role in ('owner', 'breeder', 'stallion_owner');
    select l.role into v_role from horsegpt_read.ent_horse_person l
     where l.horse_slug = p_slug and l.person_slug in (select unnest(horsegpt_read.names_group(s)) from unnest(p_person_slugs) s)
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
  from horsegpt_read.ent_person p join horsegpt_read.claim_contacts c on c.name_norm = p.name_norm
    and (p_kind = 'horse' or p.state is null or c.state is null or c.state = p.state)
  where p.slug = any(v_pages);
end $f$;
