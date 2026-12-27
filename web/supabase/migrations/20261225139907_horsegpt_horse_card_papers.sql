-- The papers on a horse's card: the last answered Coggins when it is negative, and the newest health certificate. Additive.
-- Undo: web/supabase/undo/UNDO_20261225139907_horsegpt_horse_card_papers.sql
-- A test still at the lab leaves the last answer standing. A blank or unclear answer doesn't.
create function horsegpt.horse_card_papers(p_animal uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  with answered as (
    select r.kind, r.occurred_on, coalesce(r.expires_on, (r.occurred_on + interval '1 year')::date) as expires_on, x.said
      from horsegpt.care_records r
      cross join lateral (select regexp_replace(coalesce(r.details ->> 'result', ''), '\m(non[\s-]?|un)reactive', 'negative', 'gi') as said) x
     where r.animal_id = p_animal and r.kind = 'coggins' and x.said !~* '\m(wait(ing)?|pending)\M'
     order by r.occurred_on desc, r.created_at desc limit 1)
  select coalesce(jsonb_agg(to_jsonb(p) order by p.kind), '[]'::jsonb) from (
    select a.kind, a.occurred_on, a.expires_on from answered a
     where a.said ~* '\mneg(ative)?\M' and a.said !~* '\m(pos(itive)?|reactive|not|non|suspect|inconclusive|retest|possib\w*|presum\w*)\M'
    union all
    (select r.kind, r.occurred_on, r.expires_on from horsegpt.care_records r
      where r.animal_id = p_animal and r.kind = 'health_certificate' order by r.occurred_on desc, r.created_at desc limit 1)) p;
$$;
revoke all on function horsegpt.horse_card_papers(uuid) from public, anon, authenticated;
grant execute on function horsegpt.horse_card_papers(uuid) to service_role;

-- Only the papers line is different from before.
create or replace function horsegpt.horse_card_open(p_token text, p_count boolean default true)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_card horsegpt.horse_cards; v_out jsonb; v_lines int := horsegpt.setting_int('horse_card_lines', 10);
begin
  if not horsegpt.horse_switch('horse_cards_on') then return null; end if;
  select c.* into v_card from horsegpt.horse_cards c join horsegpt.animals a on a.id = c.animal_id
   where c.token = p_token and c.stopped_at is null and c.ends_on >= current_date and a.hidden_at is null and horsegpt.horse_card_stands(c.id);
  if v_card.id is null then return null; end if;
  if p_count then update horsegpt.horse_cards set opens = opens + 1 where id = v_card.id; end if;
  select jsonb_build_object(
      'name', a.name, 'barn_name', a.barn_name, 'breed', a.breed, 'sex', a.sex, 'color', a.color, 'foal_year', a.foal_year, 'markings', a.markings,
      'label', v_card.label, 'note', v_card.note, 'ends_on', v_card.ends_on, 'parts', to_jsonb(v_card.parts),
      'photo', coalesce((select p.path from horsegpt.animal_photos p where p.animal_id = a.id and p.is_cover limit 1), a.photo_path),
      'contacts', (select coalesce(jsonb_agg(jsonb_build_object('name', c.name, 'relation', c.relation, 'phone', c.phone) order by c.sort), '[]'::jsonb)
                     from horsegpt_lockbox.emergency_contacts c where c.id = any (v_card.contact_ids) and c.user_id = v_card.created_by),
      'sire', case when 'pedigree' = any (v_card.parts) then a.sire end, 'dam', case when 'pedigree' = any (v_card.parts) then a.dam end,
      'milestones', case when 'milestones' = any (v_card.parts) then (select coalesce(jsonb_agg(to_jsonb(m)), '[]'::jsonb) from (
          select x.happened_on, x.kind, x.title from horsegpt.horse_milestones x where x.animal_id = a.id order by x.pinned desc, x.happened_on desc limit v_lines) m) end,
      'results', case when 'results' = any (v_card.parts) then (select coalesce(jsonb_agg(to_jsonb(r)), '[]'::jsonb) from (
          select e.starts_on, e.name as event, k.name as class, x.place, x.time_text, x.score, x.money_cents from horsegpt.results x
            join horsegpt.events e on e.id = x.event_id left join horsegpt.classes k on k.id = x.class_id where x.animal_id = a.id order by e.starts_on desc nulls last limit v_lines) r) end,
      'papers', case when 'papers' = any (v_card.parts) then horsegpt.horse_card_papers(a.id) end,
      'numbers', case when 'numbers' = any (v_card.parts) then (select coalesce(jsonb_agg(jsonb_build_object('kind', n.kind, 'value', n.value, 'registry', n.registry)), '[]'::jsonb)
          from horsegpt_lockbox.animal_identifiers n where n.animal_id = a.id and n.kind = 'registration') end)
    into v_out from horsegpt.animals a where a.id = v_card.animal_id;
  return v_out;
end $$;
