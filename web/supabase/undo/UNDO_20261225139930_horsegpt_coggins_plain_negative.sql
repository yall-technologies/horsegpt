-- Undo of 20261225139930_horsegpt_coggins_plain_negative.sql: the readiness check and the link rule as they were, and the links gone over again.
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
drop function if exists horsegpt.coggins_standing(uuid);
drop function if exists horsegpt.coggins_plain_negative(text);
drop function if exists horsegpt.coggins_plain_pattern();
