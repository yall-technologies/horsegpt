-- A horse card shows papers by the same rules as Horse Health. The rest of the function is unchanged. Additive.
-- How two copies of a horse are put together is in the shared file, 20261226190000.
-- Undo: web/supabase/undo/UNDO_20261226169900_horsegpt_health_joined.sql
-- The papers on a horse's card, in the function the card already asks: the good Coggins and the newest health certificate, never one the owner keeps to themselves.
create or replace function horsegpt.horse_card_papers(p_animal uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(to_jsonb(p) order by p.kind), '[]'::jsonb) from (
    select r.kind, r.occurred_on, g.until as expires_on from horsegpt.health_good_coggins(p_animal) g join horsegpt.care_records r on r.id = g.id where not r.only_me
    union all
    (select r.kind, r.occurred_on, r.expires_on from horsegpt.care_records r
      where r.animal_id = p_animal and r.kind = 'health_certificate' and not r.only_me order by r.occurred_on desc, r.created_at desc limit 1)) p;
$$;
revoke all on function horsegpt.horse_card_papers(uuid) from public, anon, authenticated;
grant execute on function horsegpt.horse_card_papers(uuid) to service_role;
