-- Undo of 20261225139930_horsegpt_coggins_plain_negative.sql: the readiness check, the link rule and the shared card's papers as they were, and the links gone over again.
create or replace function horsegpt.lane2_coggins_ready(p_horse uuid)
returns boolean language plpgsql stable security definer set search_path = '' as $$
begin
  if (select auth.uid()) is null then return false; end if;
  return exists (
    select 1 from core.graph_edges e
     where e.to_uuid = p_horse
       and e.from_type = 'health_compliance_cert'
       and e.relation_type = 'certifies'
       and e.is_active
       and (e.valid_to is null or e.valid_to > now())
       and core.edge_visible(e.from_uuid, e.to_uuid, e.visibility_scope, e.from_type, e.to_type)
  );
end $$;
update core.graph_pathways set skip_result = 'positive|pending|suspect|inconclusive', updated_at = now()
 where pathway_key = 'vetvault_certifies';
select core.sync_links('care_records', to_jsonb(r), false) from horsegpt.care_records r where r.kind = 'coggins' order by r.id;
-- The shared horse card's papers as they were (20261225139907).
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
drop function if exists horsegpt.coggins_standing(uuid);
drop function if exists horsegpt.coggins_plain_negative(text);
drop function if exists horsegpt.coggins_plain_pattern();
