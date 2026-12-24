-- Undo of 20261223087500_horsegpt_private_short_links_and_tags.sql: puts the old lookups, tagging and read rule back.
CREATE OR REPLACE FUNCTION horsegpt.resolve_canonical_slug(p_namespace text, p_slug text)
 RETURNS TABLE(thing_uuid uuid, canonical_slug text, redirect_needed boolean, merged_into uuid)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_norm text;
  v_hit core.slug_history%rowtype;
  v_resolved_uuid uuid;
  v_merged_into uuid;
  v_current_slug text;
begin
  if p_namespace not in ('person', 'horse', 'page', 'event') then return; end if;
  v_norm := regexp_replace(regexp_replace(lower(btrim(coalesce(p_slug, ''))), '[^a-z0-9]+', '-', 'g'), '(^-+|-+$)', '', 'g');
  if v_norm = '' then return; end if;

  select sh.* into v_hit from core.slug_history sh
   where sh.namespace = p_namespace and sh.slug = v_norm limit 1;
  if not found then return; end if;

  with recursive chain (u, merged_to, depth) as (
    select t.thing_uuid, t.merged_into, 0 from ident.things t where t.thing_uuid = v_hit.thing_uuid
    union all
    select t2.thing_uuid, t2.merged_into, c.depth + 1
      from chain c join ident.things t2 on t2.thing_uuid = c.merged_to
     where c.merged_to is not null and c.depth < 10
  )
  select c.u, case when c.u <> v_hit.thing_uuid then c.u else null end
    into v_resolved_uuid, v_merged_into
    from chain c order by c.depth desc limit 1;

  v_resolved_uuid := coalesce(v_resolved_uuid, v_hit.thing_uuid);

  select sh.slug into v_current_slug from core.slug_history sh
   where sh.namespace = p_namespace and sh.thing_uuid = v_resolved_uuid and sh.is_current = true
   order by sh.created_at desc limit 1;
  v_current_slug := coalesce(v_current_slug, v_hit.slug);

  return query
  select
    v_resolved_uuid as thing_uuid,
    v_current_slug as canonical_slug,
    (not v_hit.is_current or v_merged_into is not null or v_current_slug <> v_norm or v_norm <> btrim(coalesce(p_slug, ''))) as redirect_needed,
    v_merged_into as merged_into;
end $function$;

CREATE OR REPLACE FUNCTION horsegpt.resolve_uuid_permalink(p_uuid uuid)
 RETURNS TABLE(thing_uuid uuid, namespace text, canonical_slug text, merged_into uuid)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_resolved_uuid uuid;
  v_merged_into uuid;
  v_entity_type text;
  v_namespace text;
  v_slug text;
begin
  if p_uuid is null then return; end if;

  with recursive chain (u, etype, merged_to, depth) as (
    select t.thing_uuid, t.entity_type, t.merged_into, 0 from ident.things t where t.thing_uuid = p_uuid
    union all
    select t2.thing_uuid, t2.entity_type, t2.merged_into, c.depth + 1
      from chain c join ident.things t2 on t2.thing_uuid = c.merged_to
     where c.merged_to is not null and c.depth < 10
  )
  select c.u, c.etype, case when c.u <> p_uuid then c.u else null end
    into v_resolved_uuid, v_entity_type, v_merged_into
    from chain c order by c.depth desc limit 1;

  if v_resolved_uuid is null then return; end if;

  select sh.namespace, sh.slug into v_namespace, v_slug from core.slug_history sh
   where sh.thing_uuid = v_resolved_uuid and sh.is_current = true
   order by sh.created_at desc limit 1;

  if v_namespace is null then
    v_namespace := case v_entity_type
      when 'person' then 'person'
      when 'animal' then 'horse'
      when 'herd_or_lot' then 'horse'
      when 'event_show' then 'event'
      else 'page'
    end;
  end if;

  return query
  select v_resolved_uuid as thing_uuid, v_namespace as namespace, coalesce(v_slug, v_resolved_uuid::text) as canonical_slug, v_merged_into as merged_into;
end $function$;

drop function if exists horsegpt.corral_create_post(text, text, text, uuid, uuid);
CREATE OR REPLACE FUNCTION horsegpt.corral_create_post(p_body text, p_media_kind text, p_media_path text, p_group uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_id uuid; v_uid uuid := (select auth.uid());
begin
  if v_uid is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  insert into horsegpt.corral_posts (author_id, group_id, body, media_kind, media_path)
  values (v_uid, p_group, btrim(p_body), coalesce(p_media_kind, 'none'), p_media_path)
  returning id into v_id;
  insert into ident.things (entity_type, kind, home_table, home_key, claim_status, owner_user_id)
  values ('post_media_content', 'post', 'horsegpt.corral_posts', v_id::text, 'claimed', v_uid)
  on conflict (home_table, home_key) do nothing;
  return v_id;
end $function$;
revoke all on function horsegpt.corral_create_post(text, text, text, uuid) from public, anon;
grant execute on function horsegpt.corral_create_post(text, text, text, uuid) to authenticated;

drop function if exists horsegpt.corral_create_post_as_page(text, text, text, uuid, uuid, text, uuid[], uuid);
CREATE OR REPLACE FUNCTION horsegpt.corral_create_post_as_page(p_body text, p_media_kind text DEFAULT 'none'::text, p_media_path text DEFAULT NULL::text, p_group uuid DEFAULT NULL::uuid, p_posted_as_thing_uuid uuid DEFAULT NULL::uuid, p_posted_as_kind text DEFAULT NULL::text, p_tagged_entity_uuids uuid[] DEFAULT '{}'::uuid[])
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_id uuid; v_uid uuid := (select auth.uid()); v_page uuid; v_tag uuid; v_allowed boolean := false;
begin
  if v_uid is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  if p_posted_as_thing_uuid is not null then
    v_page := horsegpt.graph_resolve_uuid(p_posted_as_thing_uuid);
    select (
      horsegpt.is_admin()
      or exists (select 1 from ident.things t where t.thing_uuid = v_page and t.owner_user_id = v_uid)
      or exists (select 1 from horsegpt.business_team_roles r
                  where r.user_id = v_uid and r.business_id = v_page and r.status = 'active')
    ) into v_allowed;
    if not v_allowed then raise exception 'Not authorized to post as this page' using errcode = '42501'; end if;
  end if;
  insert into horsegpt.corral_posts (
    author_id, group_id, body, media_kind, media_path, posted_as_thing_uuid, posted_as_kind, tagged_entity_uuids
  ) values (
    v_uid, p_group, btrim(p_body), coalesce(p_media_kind, 'none'), p_media_path,
    v_page, nullif(btrim(coalesce(p_posted_as_kind, '')), ''), coalesce(p_tagged_entity_uuids, '{}'::uuid[])
  ) returning id into v_id;
  insert into ident.things (entity_type, kind, home_table, home_key, claim_status, owner_user_id)
  values ('post_media_content', 'post', 'horsegpt.corral_posts', v_id::text, 'claimed', v_uid)
  on conflict (home_table, home_key) do nothing;
  if p_tagged_entity_uuids is not null then
    foreach v_tag in array p_tagged_entity_uuids loop
      if v_tag is not null then
        insert into core.graph_edges (
          from_uuid, from_type, relation_type, to_uuid, to_type, provenance_kind, visibility_scope, confidence_score
        ) values (
          v_id, 'post_media_content', 'tagged_in', horsegpt.graph_resolve_uuid(v_tag), 'entity', 'given', 'public', 1.0
        ) on conflict (from_uuid, relation_type, to_uuid, valid_from) do nothing;
      end if;
    end loop;
  end if;
  return v_id;
end $function$;

revoke all on function horsegpt.corral_create_post_as_page(text, text, text, uuid, uuid, text, uuid[]) from public, anon;
grant execute on function horsegpt.corral_create_post_as_page(text, text, text, uuid, uuid, text, uuid[]) to authenticated;
drop index if exists horsegpt.corral_posts_author_client_ref;
alter table horsegpt.corral_posts drop column if exists client_ref;

alter policy slug_history_public_read on core.slug_history
  using (horsegpt.is_admin() or (select auth.uid()) is not null
    or exists (select 1 from ident.things t where t.thing_uuid = slug_history.thing_uuid and t.claim_status in ('claimed', 'unclaimed')));
drop function if exists core.thing_visible(uuid);
delete from horsegpt.setting_definitions where key = 'post_tags_max';
delete from horsegpt.system_settings where key = 'post_tags_max';
notify pgrst, 'reload schema';
