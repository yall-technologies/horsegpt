-- Rulebook, part 4: incentive and season rules as typed, versioned lines; a watcher that re-reads every rule
-- page on a schedule and raises an alert when one changes; and the read views Admin Studio and the AI use.
-- Safe to rerun; only adds (rules no longer seen get valid_to, never deleted). Undo: UNDO_20261219_rulebook.sql.

-- What kind of rule a line is (settings rule_kind_patterns, in listed order).
create or replace function rulebook.rule_kind(p text) returns text language sql stable as $$
  select coalesce((select e.v ->> 0 from jsonb_array_elements(rulebook.setting('rule_kind_patterns')) with ordinality e(v, i)
                   where lower(coalesce(p, '')) ~ (e.v ->> 1) order by e.i limit 1), 'other') $$;

-- The latest year a text names ("2025-26" is the 2026 season); null when it names none.
create or replace function rulebook.season_year(p text) returns int language sql immutable as $$
  select max(m[1]::int) from regexp_matches(coalesce(p, ''), '((?:19|20)\d\d)', 'g') m $$;

create or replace function rulebook.refresh_rules() returns jsonb language plpgsql as $$
declare had int := (select count(*) from rulebook.rules); n_new int; n_gone int; n_season int;
begin
  delete from rulebook.rule_work;
  insert into rulebook.rule_work (program_uuid, row_uuid, rule_kind, season_year, season_label, title, amount,
    amount_text, currency, due_text, due_date, detail, source_url, content_hash)
  select p.thing_uuid as program_uuid, r.row_uuid,
         rulebook.rule_kind(coalesce(r.item, '') || ' ' || coalesce(r.detail, '')) as rule_kind,
         coalesce(rulebook.season_year(r.year), rulebook.season_year(r.item), rulebook.season_year(r.source_url)) as season_year,
         r.year as season_label, coalesce(nullif(btrim(r.item), ''), left(r.detail, 120), '(no title)') as title,
         case when r.amount ~ '^\s*[$€]?\s*[0-9][0-9,]*(\.[0-9]+)?\s*$'
              then replace(regexp_replace(r.amount, '[^0-9.,]', '', 'g'), ',', '')::numeric end as amount,
         r.amount as amount_text,
         coalesce((select c.key from jsonb_each_text(rulebook.setting('currency_patterns')) c(key, pat)
                   where lower(coalesce(r.amount, '') || ' ' || coalesce(r.detail, '')) ~ c.pat limit 1),
                  p.currency, case when r.amount like '%$%' then 'USD' end) as currency,
         r.due_date as due_text, rulebook.try_date(r.due_date) as due_date, r.detail, r.source_url,
         md5(concat_ws('|', r.item, r.amount, r.due_date, r.detail, r.year)) as content_hash
  from barrel_db.incentive_rules_fees r join rulebook.programs p on p.barrel_slug = r.program_slug;

  with ins as (
    insert into rulebook.rules (program_uuid, rule_kind, season_year, season_label, title, amount, amount_text,
      currency, due_text, due_date, detail, source_url, origin_table, origin_row, content_hash, version)
    select r.program_uuid, r.rule_kind, r.season_year, r.season_label, r.title, r.amount, r.amount_text, r.currency,
           r.due_text, r.due_date, r.detail, r.source_url, 'barrel_db.incentive_rules_fees', r.row_uuid, r.content_hash,
           1 + coalesce((select max(x.version) from rulebook.rules x where x.program_uuid = r.program_uuid
                         and x.title = r.title and x.season_year is not distinct from r.season_year), 0)
    from (select distinct on (program_uuid, content_hash) * from rulebook.rule_work order by program_uuid, content_hash) r
    on conflict (program_uuid, org_uuid, content_hash) do update set last_seen = now(), valid_to = null
    returning rule_uuid, program_uuid, title, (xmax = 0) as is_new)
  insert into rulebook.changes (kind, thing_uuid, rule_uuid, detail)
  select 'rule added', program_uuid, rule_uuid, title from ins where is_new and had > 0;
  get diagnostics n_new = row_count;

  with gone as (
    update rulebook.rules x set valid_to = now()
    where x.origin_table = 'barrel_db.incentive_rules_fees' and x.valid_to is null
      and not exists (select 1 from rulebook.rule_work w where w.program_uuid = x.program_uuid and w.content_hash = x.content_hash)
    returning rule_uuid, program_uuid, title)
  insert into rulebook.changes (kind, thing_uuid, rule_uuid, detail)
  select 'rule no longer listed', program_uuid, rule_uuid, title from gone;
  get diagnostics n_gone = row_count;

  -- Season rules (how standings count) belong to the association, with every setting kept in params.
  insert into rulebook.rules (org_uuid, rule_kind, title, detail, params, source_url, origin_table, origin_row, content_hash)
  select a.thing_uuid, k.kind, k.title, s.note, k.params, s.source_urls::text, k.origin, s.row_uuid, md5(k.params::text)
  from (select row_uuid, assoc, note, source_urls, to_jsonb(sr) - 'row_uuid' - 'updated_at' as j
        from horsegpt_read.season_rules sr) s
  cross join lateral (values ('season', upper(s.assoc) || ' season rules', s.j, 'horsegpt_read.season_rules')) k(kind, title, params, origin)
  join lateral (select al.thing_uuid from rulebook.aliases al where al.target_kind = 'org'
                and al.alias_norm = rulebook.norm(s.assoc) order by al.score desc limit 1) a on true
  on conflict (program_uuid, org_uuid, content_hash) do update set last_seen = now(), valid_to = null;
  insert into rulebook.rules (org_uuid, rule_kind, title, params, origin_table, origin_row, content_hash)
  select a.thing_uuid, 'season_event', upper(e.assoc) || ' event counting: ' || e.match_kind, to_jsonb(e) - 'row_uuid',
         'horsegpt_read.season_event_rules', e.row_uuid, md5((to_jsonb(e) - 'row_uuid')::text)
  from horsegpt_read.season_event_rules e
  join lateral (select al.thing_uuid from rulebook.aliases al where al.target_kind = 'org'
                and al.alias_norm = rulebook.norm(e.assoc) order by al.score desc limit 1) a on true
  on conflict (program_uuid, org_uuid, content_hash) do update set last_seen = now(), valid_to = null;
  get diagnostics n_season = row_count;
  return jsonb_build_object('rule_lines_read', (select count(*) from rulebook.rule_work), 'new_rules_logged', n_new,
                            'rules_gone', n_gone, 'season_event_rules', n_season,
                            'rules_current', (select count(*) from rulebook.rules where valid_to is null));
end $$;

-- Pages to watch: every rule source page, and every org and program website. New ones are added each run.
create or replace function rulebook.refresh_watch_list() returns integer language sql as $$
  with ins as (
    insert into rulebook.watch_pages (url, thing_uuid, why)
    select distinct on (url) url, thing_uuid, why from (
      select source_url as url, program_uuid as thing_uuid, 'incentive rules page' as why, 1 as pri
      from rulebook.rules where source_url ~ '^https?://' and program_uuid is not null
      union all select website, thing_uuid, 'program website', 2 from rulebook.programs where website ~ '^https?://'
      union all select website, thing_uuid, 'org website', 3 from rulebook.orgs
        where website ~ '^https?://' and status = 'confirmed') u
    order by url, pri
    on conflict do nothing returning 1)
  select count(*)::int from ins $$;

-- Pages due for a check, for the watcher (scripts/loaders/rulebook_watch/pull.py).
create or replace view rulebook.watch_due as
select url from rulebook.watch_pages where active and next_check <= now()
order by last_checked nulls first, url limit (select rulebook.num('watch.pages_per_run'))::int;

-- Reads what the watcher loaded into page_checks: a changed page logs a change and raises one open
-- schema_drift alert under rulebook_changes (a GitHub issue through pipeline notify.py: "the page changed");
-- a page that is gone (404/410) raises one pull_failed alert. Both use the alert kinds that already exist.
create or replace function rulebook.process_page_checks() returns jsonb language plpgsql as $$
declare c record; w rulebook.watch_pages; changed int := 0; gone int := 0; seen int := 0;
begin
  for c in select * from rulebook.page_checks where processed_at is null order by id loop
    select * into w from rulebook.watch_pages where url = c.url;
    seen := seen + 1;
    if c.http_status in (404, 410) then
      gone := gone + 1;
      insert into rulebook.changes (kind, thing_uuid, url, detail) values ('rule page gone', w.thing_uuid, c.url, 'HTTP ' || c.http_status);
      perform rulebook.raise_alert('pull_failed', c.url);
    elsif c.content_hash is not null and w.last_hash is not null and c.content_hash <> w.last_hash then
      changed := changed + 1;
      insert into rulebook.changes (kind, thing_uuid, url, detail) values ('rule page changed', w.thing_uuid, c.url, coalesce(left(c.excerpt, 500), 'page changed'));
      perform rulebook.raise_alert('schema_drift', c.url);
    end if;
    update rulebook.watch_pages set last_status = c.http_status, last_checked = c.checked_at,
      last_hash = coalesce(c.content_hash, last_hash),
      last_changed = case when c.content_hash is distinct from last_hash and last_hash is not null and c.content_hash is not null
                          then c.checked_at else last_changed end,
      next_check = c.checked_at + make_interval(days => rulebook.num('watch.every_days')::int)
    where url = c.url;
    update rulebook.page_checks set processed_at = now() where id = c.id;
  end loop;
  perform rulebook.close_reviewed_alerts();
  return jsonb_build_object('checked', seen, 'changed', changed, 'gone', gone);
end $$;

-- One open alert per kind; repeats add the page to it. The alert sits on its own source row (rulebook_changes)
-- so the watcher's own run, which closes its alerts that did not happen again, never closes it. It closes when
-- every page change has been reviewed (rulebook.mark_change_reviewed).
create or replace function rulebook.raise_alert(p_kind text, p_url text) returns void language plpgsql as $$
begin
  update pipeline.alerts set last_seen = now(), times_seen = times_seen + 1,
    detail = left(detail || chr(10) || p_url, 4000)
  where source_slug = 'rulebook_changes' and kind = p_kind and resolved_at is null;
  if not found then
    insert into pipeline.alerts (source_slug, kind, detail)
    values ('rulebook_changes', p_kind, case p_kind when 'schema_drift' then 'Rule pages changed; review in rulebook.changes:'
                                                else 'Rule pages no longer found:' end || chr(10) || p_url);
  end if;
end $$;

insert into pipeline.sources (slug, name, url, kind, login, rank, repull_every, enabled, fields_wanted, client_module, note)
values ('rulebook_watch', 'Rulebook page watcher', 'https://horsegpt.com', 'association and incentive rule pages',
        'none', 90, '1 day', true, 'page text hash, status, excerpt', 'rulebook_watch',
        'Re-reads every rule page in rulebook.watch_pages on its own schedule (settings watch.every_days) and alerts on change.'),
       ('rulebook_changes', 'Rulebook changes waiting for review', 'https://horsegpt.com', 'alerts only, never pulled',
        'none', 91, '365 days', false, 'none', null,
        'Holds the open alert for rule pages that changed or went missing until each change is reviewed.')
on conflict (slug) do nothing;
