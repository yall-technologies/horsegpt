-- Rulebook, part 5: what people and the AI read, the review list, and one call that refreshes everything.
-- Undo: UNDO_20261219_rulebook.sql.

-- Each link with its plain-word names and whether it counts as confirmed (score at or above auto_link_min).
create or replace view rulebook.link_names as
select l.id, l.subject_uuid, l.subject_table, coalesce(ts.label, l.evidence) as subject_name, ts.kind as subject_kind,
       l.rel, l.object_uuid, coalesce(o.name, p.name) as object_name, coalesce(o.kind, 'program') as object_kind,
       l.season, l.score, l.method, l.evidence, l.status,
       case when l.status = 'rejected' then 'rejected'
            when l.status = 'confirmed' or l.score >= rulebook.num('auto_link_min') then 'confirmed'
            else 'suggested' end as shown_as
from rulebook.links l
left join ident.things ts on ts.thing_uuid = l.subject_uuid
left join rulebook.orgs o on o.thing_uuid = l.object_uuid
left join rulebook.programs p on p.thing_uuid = l.object_uuid;

-- One card per org: what it is, who runs its programs, how many events it sanctions or produces, its rules.
create or replace view rulebook.org_card as
select o.thing_uuid, o.kind, o.name, o.abbrev, o.website, o.status, o.origin,
  (select count(*) from rulebook.links l where l.object_uuid = o.thing_uuid and l.rel = 'run_by') as programs,
  (select count(*) from rulebook.links l where l.object_uuid = o.thing_uuid and l.rel = 'sanctioned_by') as events_sanctioned,
  (select count(*) from rulebook.links l where l.object_uuid = o.thing_uuid and l.rel in ('produced_by', 'organized_by')) as events_run,
  (select count(*) from rulebook.rules r where r.org_uuid = o.thing_uuid and r.valid_to is null) as rules,
  (select string_agg(a.alias_raw, ' | ' order by a.alias_raw) from rulebook.aliases a where a.thing_uuid = o.thing_uuid) as also_called
from rulebook.orgs o where o.merged_into is null;

-- One card per program: who runs it, its rules by season, horses linked, and when its pages were last checked.
create or replace view rulebook.program_card as
select p.thing_uuid, p.slug, p.name, p.kind, p.website, p.currency,
  (select string_agg(o.name, ', ') from rulebook.links l join rulebook.orgs o on o.thing_uuid = l.object_uuid
   where l.subject_uuid = p.thing_uuid and l.rel = 'run_by') as run_by,
  (select count(*) from rulebook.rules r where r.program_uuid = p.thing_uuid and r.valid_to is null) as rules,
  (select max(r.season_year) from rulebook.rules r where r.program_uuid = p.thing_uuid and r.valid_to is null) as latest_season,
  (select count(*) from rulebook.links l where l.object_uuid = p.thing_uuid and l.rel in ('nominated_to', 'enrolled_in', 'paid_in')) as horse_links,
  (select max(w.last_checked) from rulebook.watch_pages w where w.thing_uuid = p.thing_uuid) as pages_checked_at,
  (select max(w.last_changed) from rulebook.watch_pages w where w.thing_uuid = p.thing_uuid) as pages_changed_at
from rulebook.programs p where p.merged_into is null;

-- What still needs a person: suggested orgs, kinds not known, and links below the auto-link line.
create or replace view rulebook.review as
select 'org' as item, o.thing_uuid as id, o.name as what, o.kind as detail, o.kind_score as score, o.origin as source
from rulebook.orgs o where o.status = 'suggested'
union all
select 'link', l.subject_uuid, l.subject_name || ' ' || l.rel || ' ' || l.object_name, l.method, l.score, l.subject_table
from rulebook.link_names l where l.shown_as = 'suggested' and l.object_kind <> 'program';

-- Coverage numbers for the Health page and the tracker: how much is tagged and how fresh it is.
create or replace view rulebook.coverage as
select
  (select count(*) from rulebook.orgs where merged_into is null) as orgs,
  (select count(*) from rulebook.orgs where merged_into is null and kind = 'association') as associations,
  (select count(*) from rulebook.orgs where merged_into is null and kind = 'producer') as producers,
  (select count(*) from rulebook.orgs where status = 'suggested') as orgs_to_review,
  (select count(*) from rulebook.programs where merged_into is null) as programs,
  (select count(distinct subject_uuid) from rulebook.links where rel = 'run_by') as programs_with_org,
  (select count(distinct subject_uuid) from rulebook.links where rel = 'sanctioned_by') as events_with_association,
  (select count(distinct subject_uuid) from rulebook.links where rel in ('produced_by', 'organized_by')) as events_with_producer,
  (select count(distinct subject_uuid) from rulebook.links where rel in ('nominated_to', 'enrolled_in', 'paid_in')) as horses_in_programs,
  (select count(*) from rulebook.rules where valid_to is null) as rules_current,
  (select count(*) from rulebook.rules where valid_to is null and season_year is null and rule_kind <> 'season') as rules_without_season,
  (select count(*) from rulebook.watch_pages where active) as pages_watched,
  (select count(*) from rulebook.watch_pages where active and last_checked is null) as pages_never_checked,
  (select count(*) from rulebook.changes where reviewed_at is null) as changes_to_review;

-- Every refresh step in order. Each is its own statement, so callers that must stay under the 2 minute
-- statement limit (the pipeline's after_load list) call them one by one instead of refresh_all().
create or replace view rulebook.refresh_steps as
select * from (values
  (1, 'select rulebook.seed_orgs()'), (2, 'select rulebook.seed_programs()'), (3, 'select rulebook.link_programs()'),
  (4, 'select rulebook.refresh_next_mention()  -- repeat until it returns 0'),
  (5, 'select rulebook.refresh_system_events()'), (6, 'select rulebook.refresh_horses()'),
  (7, 'select rulebook.refresh_rules()'), (8, 'select rulebook.refresh_watch_list()'),
  (9, 'select rulebook.refresh_association_rules()')) s(step, sql);

-- Editors (Admin Studio calls these; each writes who decided and when).
create or replace function rulebook.close_reviewed_alerts() returns integer language sql as $$
  with c as (
    update pipeline.alerts a set resolved_at = now()
    where a.source_slug = 'rulebook_changes' and a.resolved_at is null
      and not exists (select 1 from rulebook.changes ch where ch.reviewed_at is null and ch.url is not null
                      and ch.kind = case a.kind when 'schema_drift' then 'rule page changed' else 'rule page gone' end)
    returning 1)
  select count(*)::int from c $$;

create or replace function rulebook.mark_change_reviewed(p_id bigint, p_by text) returns integer language plpgsql as $$
begin
  update rulebook.changes set reviewed_by = p_by, reviewed_at = now() where id = p_id and reviewed_at is null;
  return rulebook.close_reviewed_alerts();
end $$;

create or replace function rulebook.decide_org(p_org uuid, p_status text, p_kind text, p_by text) returns void
language sql as $$
  update rulebook.orgs set status = p_status, kind = coalesce(p_kind, kind), kind_score = 1, updated_by = p_by,
    updated_at = now() where thing_uuid = p_org $$;

-- Two orgs that are the same: the second points at the first and its aliases and links move over.
create or replace function rulebook.merge_org(p_keep uuid, p_into_keep uuid, p_by text) returns void
language plpgsql as $$
begin
  insert into rulebook.aliases (alias_norm, target_kind, thing_uuid, alias_raw, method, score)
  select alias_norm, target_kind, p_keep, alias_raw, 'merged by ' || p_by, score from rulebook.aliases
  where thing_uuid = p_into_keep on conflict do nothing;
  insert into rulebook.links (subject_uuid, subject_table, rel, object_uuid, score, method, evidence, season, status,
                              decided_by, decided_at)
  select subject_uuid, subject_table, rel, p_keep, score, method, evidence, season, status, p_by, now()
  from rulebook.links where object_uuid = p_into_keep on conflict do nothing;
  update rulebook.links set status = 'rejected', decided_by = p_by, decided_at = now() where object_uuid = p_into_keep;
  update rulebook.orgs set merged_into = p_keep, updated_by = p_by, updated_at = now() where thing_uuid = p_into_keep;
end $$;

create or replace function rulebook.decide_link(p_id bigint, p_status text, p_by text) returns void language sql as $$
  update rulebook.links set status = p_status, decided_by = p_by, decided_at = now() where id = p_id $$;

create or replace function rulebook.set_setting(p_key text, p_value jsonb, p_by text) returns void language sql as $$
  update rulebook.settings set value = p_value, updated_by = p_by, updated_at = now() where key = p_key $$;
