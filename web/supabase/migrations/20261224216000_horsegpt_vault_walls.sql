-- Knowledge notebooks stay inside their own walls: a search reads the notebook asked about and what is linked to it, and a
-- notebook can only be filed under yourself or a business you work for. Undo: supabase/undo/UNDO_20261224216000_horsegpt_vault_walls.sql

create function horsegpt.knowledge_tenant_ok(p_tenant uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select p_tenant is null or p_tenant = (select auth.uid())
      or exists (select 1 from horsegpt.business_team_roles r where r.business_id = p_tenant and r.user_id = (select auth.uid()) and r.status = 'active')
      or exists (select 1 from horsegpt.org_members m where m.profile_id = p_tenant and m.user_id = (select auth.uid()) and m.status = 'active');
$$;
revoke all on function horsegpt.knowledge_tenant_ok(uuid) from public, anon;
grant execute on function horsegpt.knowledge_tenant_ok(uuid) to authenticated;

drop policy knowledge_notebooks_insert on horsegpt.knowledge_notebooks;
create policy knowledge_notebooks_insert on horsegpt.knowledge_notebooks for insert to authenticated with check (owner_user_id = (select auth.uid()) and horsegpt.knowledge_tenant_ok(tenant_uuid));

drop policy knowledge_notebooks_update on horsegpt.knowledge_notebooks;
create policy knowledge_notebooks_update on horsegpt.knowledge_notebooks for update to authenticated
  using (owner_user_id = (select auth.uid()) or horsegpt.is_admin()) with check ((owner_user_id = (select auth.uid()) and horsegpt.knowledge_tenant_ok(tenant_uuid)) or horsegpt.is_admin());

CREATE OR REPLACE FUNCTION horsegpt.search_knowledge_chunks(p_notebook uuid, p_query text, p_limit integer, p_query_embedding real[] DEFAULT NULL::real[])
 RETURNS TABLE(chunk_id uuid, rule_code text, section_title text, page_no integer, precedence_rank integer, citation text, body text, score numeric)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_k integer;
  v_limit integer;
begin
  if (select auth.uid()) is null then
    raise exception 'Sign in first' using errcode = '42501';
  end if;
  select coalesce(s.value_int, 60) into v_k from horsegpt.ai_runtime_settings s where s.key = 'rrf_k';
  v_limit := coalesce(p_limit, 8);
  return query
  with allowed as (
    select c.*
      from horsegpt.knowledge_vault_chunks c
      join horsegpt.knowledge_notebooks n on n.id = c.notebook_id
     where c.notebook_id = p_notebook
       and c.status = 'active'
       and (c.effective_to is null or c.effective_to >= current_date)
       and (
         horsegpt.is_admin()
         or n.visibility = 'public'
         or n.owner_user_id = (select auth.uid())
         or exists (
           select 1 from horsegpt.business_team_roles r
            where r.business_id = n.tenant_uuid and r.user_id = (select auth.uid()) and r.status = 'active'
         )
         or exists (
           select 1 from horsegpt.org_members m
            where m.profile_id = n.tenant_uuid and m.user_id = (select auth.uid()) and m.status = 'active'
         )
       )
  ),
  home as (
    select n.owner_user_id, n.tenant_uuid,
           array_append(array(select c.thing_uuid from horsegpt.knowledge_vault_chunks c where c.notebook_id = n.id), n.thing_uuid) as things
      from horsegpt.knowledge_notebooks n where n.id = p_notebook
  ),
  linked as (
    select c.*
      from horsegpt.knowledge_vault_chunks c
      join horsegpt.knowledge_notebooks n on n.id = c.notebook_id
     where c.status = 'active'
       and n.id <> p_notebook
       -- Only what is linked to the notebook being asked about, and only from its own owner or the HorseGPT team.
       and exists (select 1 from home h, core.graph_edges e
                    where e.is_active
                      and ((e.from_uuid = any (h.things) and e.to_uuid in (c.thing_uuid, n.thing_uuid))
                        or (e.to_uuid = any (h.things) and e.from_uuid in (c.thing_uuid, n.thing_uuid)))
                      and (n.owner_user_id = h.owner_user_id or n.tenant_uuid = h.tenant_uuid
                        or (n.visibility = 'public' and exists (select 1 from horsegpt.admins ad where ad.user_id = n.owner_user_id))))
       and (c.effective_to is null or c.effective_to >= current_date)
       and (
         horsegpt.is_admin()
         or n.visibility = 'public'
         or n.owner_user_id = (select auth.uid())
         or exists (
           select 1 from horsegpt.business_team_roles r
            where r.business_id = n.tenant_uuid and r.user_id = (select auth.uid()) and r.status = 'active'
         )
         or exists (
           select 1 from horsegpt.org_members m
            where m.profile_id = n.tenant_uuid and m.user_id = (select auth.uid()) and m.status = 'active'
         )
       )
  ),
  pool as (
    select * from allowed
    union
    select * from linked
  ),
  sparse as (
    select a.id, row_number() over (
      order by ts_rank(coalesce(a.tsv, to_tsvector('english', a.body)), websearch_to_tsquery('english', p_query)) desc,
               extensions.similarity(a.body, p_query) desc
    ) as rnk
      from pool a
     where coalesce(a.tsv, to_tsvector('english', a.body)) @@ websearch_to_tsquery('english', p_query)
        or extensions.similarity(a.body, p_query) >= 0.25
  ),
  dense as (
    select a.id, row_number() over (
      order by (
        select coalesce(sum(e.x * q.x), 0)
          from unnest(a.embedding) with ordinality as e(x, i)
          join unnest(p_query_embedding) with ordinality as q(x, i) on q.i = e.i
      ) desc
    ) as rnk
      from pool a
     where p_query_embedding is not null and a.embedding is not null
  )
  select a.id, a.rule_code, a.section_title, a.page_no, a.precedence_rank,
         ('[' || coalesce(a.org_label, 'Org') || ' · ' || coalesce(a.rule_code, 'Rule') || ' · Page '
           || coalesce(a.page_no::text, '-') || ' · ' || coalesce(a.effective_from::text, 'undated') || ']') as citation,
         a.body,
         (coalesce(1.0 / (v_k + s.rnk), 0) + coalesce(1.0 / (v_k + d.rnk), 0))::numeric as score
    from pool a
    left join sparse s on s.id = a.id
    left join dense d on d.id = a.id
   where s.id is not null or d.id is not null
   order by a.precedence_rank asc, score desc
   limit v_limit;
end $function$;
