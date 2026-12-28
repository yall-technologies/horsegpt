-- Undo of 20261226169900_horsegpt_health_joined.sql: the papers on a horse's card as they were before Horse Health.
create or replace function horsegpt.horse_card_papers(p_animal uuid)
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
