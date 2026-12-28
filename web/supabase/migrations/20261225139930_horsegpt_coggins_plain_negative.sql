-- A horse's Coggins readiness needs a plain negative result, in date, on the newest Coggins record. When in doubt, it isn't ready.
-- Changes no member record. The rule for the links between a Coggins and its horse is set again, and the links already written follow it.
-- Runs after the stopped jobs file (20261225139920).
-- Undo: supabase/undo/UNDO_20261225139930_horsegpt_coggins_plain_negative.sql

-- The whole result has to be one of these plain wordings, start to end. The link rule, the readiness check and the shared horse card read this
-- one list. The screens and event check-in read the same list in web/src/features/uploads-documents/domain/coggins-plain.ts: change both
-- together (supabase/test/rls_coggins_plain_negative.mjs fails when they differ).
create function horsegpt.coggins_plain_pattern()
returns text language sql immutable set search_path = '' as $$
  select '^(?!.*\([^a-z()]*\))[ \t\r\n]*' || lead || '*' || neg || '(' || gap || '((for[ \t\r\n]+)?' || test || '(' || gap || 'antibod(y|ies))?(' || gap || '(test|result))?|test|result))?[ \t\r\n]*\)?\.?[ \t\r\n]*$'
    from (select '(neg|negativ[eoa]|(non[ -]?|un)reactive)'::text as neg, '(agid|c?elisa|eia|coggins)'::text as test, '[ \t\r\n.,:;/()-]+'::text as gap) w
    cross join lateral (select '((patient|current|came|back|tests?|tested|results?|resultado|prueba|' || w.test || '|' || w.neg || ')' || w.gap || ')' as lead) l;
$$;
create function horsegpt.coggins_plain_negative(p_result text)
returns boolean language sql immutable set search_path = '' as $$
  select coalesce(p_result ~* horsegpt.coggins_plain_pattern(), false);
$$;

-- The horse's newest Coggins, only when it is plainly negative and in date. The same record event check-in looks at.
create function horsegpt.coggins_standing(p_horse uuid)
returns uuid language sql stable security definer set search_path = '' as $$
  select c.id
    from (select r.id, r.occurred_on, r.details ->> 'result' as said,
                 coalesce(r.expires_on, r.next_due_on, (r.occurred_on + interval '12 months')::date) as until
            from horsegpt.care_records r
           where r.animal_id = p_horse and r.kind = 'coggins'
           order by r.occurred_on desc, r.created_at desc
           limit 1) c
   where horsegpt.coggins_plain_negative(c.said) and c.until >= current_date
     and c.occurred_on <= current_date + 1; -- a day ahead is still today in some time zones
$$;
revoke all on function horsegpt.coggins_plain_pattern() from public, anon, authenticated;
revoke all on function horsegpt.coggins_plain_negative(text) from public, anon, authenticated;
revoke all on function horsegpt.coggins_standing(uuid) from public, anon, authenticated;
grant execute on function horsegpt.coggins_plain_pattern() to service_role;
grant execute on function horsegpt.coggins_plain_negative(text) to service_role;
grant execute on function horsegpt.coggins_standing(uuid) to service_role;

-- The link still says who may ask; the record itself now says whether it counts.
create or replace function horsegpt.lane2_coggins_ready(p_horse uuid)
returns boolean language plpgsql stable security definer set search_path = '' as $$
begin
  if (select auth.uid()) is null then return false; end if;
  return exists (
    select 1 from core.graph_edges e
     where e.to_uuid = p_horse
       and e.from_uuid = horsegpt.coggins_standing(p_horse)
       and e.from_type = 'health_compliance_cert'
       and e.relation_type = 'certifies'
       and e.is_active
       and (e.valid_to is null or e.valid_to > now())
       and core.edge_visible(e.from_uuid, e.to_uuid, e.visibility_scope, e.from_type, e.to_type)
  );
end $$;

-- A Coggins is linked to its horse as a certificate only when it is plainly negative: anything else is skipped.
update core.graph_pathways set skip_result = '^(?!' || horsegpt.coggins_plain_pattern() || ')', updated_at = now()
 where pathway_key = 'vetvault_certifies';

-- The papers on a shared horse card: the same list decides whether a Coggins is shown. Nothing else in it is different.
create or replace function horsegpt.horse_card_papers(p_animal uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  with answered as (
    select r.kind, r.occurred_on, coalesce(r.expires_on, (r.occurred_on + interval '1 year')::date) as expires_on, r.details ->> 'result' as said
      from horsegpt.care_records r
     where r.animal_id = p_animal and r.kind = 'coggins' and coalesce(r.details ->> 'result', '') !~* '\m(wait(ing)?|pending)\M'
     order by r.occurred_on desc, r.created_at desc limit 1)
  select coalesce(jsonb_agg(to_jsonb(p) order by p.kind), '[]'::jsonb) from (
    select a.kind, a.occurred_on, a.expires_on from answered a where horsegpt.coggins_plain_negative(a.said)
    union all
    (select r.kind, r.occurred_on, r.expires_on from horsegpt.care_records r
      where r.animal_id = p_animal and r.kind = 'health_certificate' order by r.occurred_on desc, r.created_at desc limit 1)) p;
$$;

-- The links already written, gone over once by the new rule.
select core.sync_links('care_records', to_jsonb(r), false) from horsegpt.care_records r where r.kind = 'coggins' order by r.id;
