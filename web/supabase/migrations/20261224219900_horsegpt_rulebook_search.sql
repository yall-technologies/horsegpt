-- The chat's rulebook lookup only found a passage that held every word of the question, so most questions found nothing.
-- Now it ranks passages by how many of the question's words they hold, rare words first, counts words that mean the same,
-- and reads only an association's own books when the question names it. Books are added on Admin > Knowledge sources,
-- in one step, with a reason in the audit log; a book that a newer one replaces is kept and no longer read.
-- Runs before the app code that uses it. No saved row changes.
-- Undo: supabase/undo/UNDO_20261224219900_horsegpt_rulebook_search.sql
insert into horsegpt.system_settings
  (key, value, is_public, owner_only, description, value_kind, min_value, max_value, max_length, nullable, label, category, unit) values
  ('knowledge_least_percent', '25'::jsonb, false, false, 'A passage is left out when it holds less of the question than this. Rare words count more.', 'integer', 1, 90, null, false, 'Least match for a rulebook passage', 'Rulebooks', 'percent'),
  ('knowledge_same_words', '"rodeo = event, standings = championship points = world standings, round = go, turnout = turn out, equipment = tack = gear, limit = maximum = no more than, banned = prohibited = not permitted, timer = electric eye = stopwatch, dress = attire = clothing"'::jsonb, false, false, 'Words rulebooks use for the same thing. Put = between words that mean the same and a comma between groups.', 'text', null, null, 4000, false, 'Words that mean the same', 'Rulebooks', null),
  ('knowledge_part_letters', '1200'::jsonb, false, false, 'A new book is split into passages of up to this length. Books already loaded stay as they are.', 'integer', 400, 6000, null, false, 'Longest passage', 'Rulebooks', 'letters'),
  ('knowledge_book_megabytes', '25'::jsonb, false, false, 'A larger file is not read.', 'integer', 1, 60, null, false, 'Largest book file', 'Rulebooks', 'MB'),
  ('knowledge_book_wait_seconds', '30'::jsonb, false, false, 'How long to wait for the site that holds the book, and then for its pages to be read.', 'integer', 5, 50, null, false, 'Longest wait for a book', 'Rulebooks', 'seconds')
on conflict (key) do nothing;

insert into horsegpt.setting_definitions (key, app_id, category, value_type, bounds_json, unit, label, help_text, risk_level)
select s.key, case when s.key in ('knowledge_least_percent', 'knowledge_same_words') then 'chat-ai' else 'admin-support' end, s.category, s.value_kind,
       jsonb_strip_nulls(jsonb_build_object('min', s.min_value, 'max', s.max_value, 'max_length', s.max_length)), s.unit, s.label, s.description, 'low'
  from horsegpt.system_settings s where s.key in ('knowledge_least_percent', 'knowledge_same_words', 'knowledge_part_letters', 'knowledge_book_megabytes', 'knowledge_book_wait_seconds')
on conflict (key) do nothing;

create or replace function horsegpt.knowledge_search(p_q text, p_limit integer default 8)
returns table (chunk_id uuid, source_id uuid, heading text, body text, rank real, title text, publisher text, year integer, url text, kind text)
language sql stable security definer set search_path = '' set jit = off as $$
  with words as (
    select distinct t.lexeme from unnest(to_tsvector('english', left(coalesce(p_q, ''), 300))) t
  ), books as (
    select s.*, to_tsvector('english', coalesce(s.organization, case when s.publisher !~ '\s' then s.publisher end, '')) as org from horsegpt.knowledge_sources s
     where horsegpt.is_member() and coalesce(s.in_force_to, current_date) >= current_date and coalesce(s.in_force_from, current_date) <= current_date
  ), named as (
    select b.id from books b where exists (select 1 from words w where b.org @@ quote_literal(w.lexeme)::tsquery)
  ), scope as (
    select b.* from books b where b.organization is null or b.id in (select n.id from named n) or not exists (select 1 from named)
  ), about as (
    -- The association's own names, "rule" and "book" say which book to open, not which passage.
    select distinct t.lexeme from books b, unnest(b.org || to_tsvector('english', 'rule rulebook book')) t
  ), same as (
    select g.n, phraseto_tsquery('english', w) as q
      from regexp_split_to_table((select s.value #>> '{}' from horsegpt.system_settings s where s.key = 'knowledge_same_words'), ',') with ordinality g(line, n),
           regexp_split_to_table(g.line, '=') w
     where numnode(phraseto_tsquery('english', w)) > 0
  ), asked as (
    select w.lexeme, coalesce((select string_agg('(' || o.q::text || ')', ' | ') from same m join same o on o.n = m.n
                                where m.q::text = quote_literal(w.lexeme)), quote_literal(w.lexeme))::tsquery as q
      from words w where w.lexeme not in (select a.lexeme from about a)
  ), hits as (
    -- Each word counts more when a passage says it often, and more again in the name of its section.
    select c.id, a.lexeme, least(1, 0.6 + 2 * ts_rank(c.tsv, a.q, 1) + case when to_tsvector('english', coalesce(c.heading, '')) @@ a.q then 0.2 else 0 end) as says
      from asked a join horsegpt.knowledge_chunks c on c.tsv @@ a.q join scope s on s.id = c.source_id
  ), weights as (
    select a.lexeme, ln(1 + (select count(*) from horsegpt.knowledge_chunks c join scope s on s.id = c.source_id)::numeric
                          / greatest(1, (select count(*) from hits h where h.lexeme = a.lexeme))) as weight
      from asked a
  ), scored as (
    select h.id, (100 * sum(w.weight * h.says) / (select nullif(sum(x.weight), 0) from weights x))::real as score
      from hits h join weights w on w.lexeme = h.lexeme group by h.id
  )
  select c.id, s.id, c.heading, c.body, r.score, s.title, s.publisher, s.year, s.url, s.kind
    from scored r join horsegpt.knowledge_chunks c on c.id = r.id join scope s on s.id = c.source_id
   where r.score >= horsegpt.setting_int('knowledge_least_percent', 25)
   order by r.score desc, ts_rank_cd(c.tsv, plainto_tsquery('english', left(p_q, 300))) desc, s.id, c.seq
   limit greatest(1, least(coalesce(p_limit, 8), 20));
$$;

-- Adds one book with all its passages, or nothing at all. p_replaces is the book it takes the place of.
create or replace function horsegpt.admin_add_knowledge(
  p_title text, p_organization text, p_publisher text, p_year integer, p_url text, p_kind text, p_parts jsonb, p_reason text, p_replaces uuid default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_parts integer;
begin
  if not horsegpt.is_admin() then raise exception 'Only an admin can add a book' using errcode = '42501'; end if;
  if jsonb_typeof(p_parts) is distinct from 'array' or jsonb_array_length(p_parts) = 0 then
    raise exception 'HG_BAD_VALUE: the book has no text' using errcode = '22023';
  end if;
  if exists (select 1 from horsegpt.knowledge_sources s where s.url = p_url and s.id is distinct from p_replaces and coalesce(s.in_force_to, current_date) >= current_date) then
    raise exception 'HG_ALREADY_HELD: this book is already here' using errcode = '23505';
  end if;
  insert into horsegpt.knowledge_sources (title, organization, publisher, year, url, kind, data_as_of)
  values (btrim(p_title), nullif(btrim(p_organization), ''), nullif(btrim(p_publisher), ''), p_year, p_url, p_kind, current_date) returning id into v_id;
  insert into horsegpt.knowledge_chunks (source_id, seq, heading, body)
  select v_id, (x.n - 1)::integer, x.part ->> 'heading', x.part ->> 'body' from jsonb_array_elements(p_parts) with ordinality x(part, n);
  get diagnostics v_parts = row_count;
  if p_replaces is not null then
    update horsegpt.knowledge_sources set in_force_to = current_date - 1 where id = p_replaces and id <> v_id;
    if not found then raise exception 'HG_BAD_VALUE: the older book is gone' using errcode = '22023'; end if;
  end if;
  perform horsegpt.audit_write('knowledge.add', 'knowledge_source', v_id::text, null,
    jsonb_build_object('title', btrim(p_title), 'url', p_url, 'passages', v_parts, 'replaces', p_replaces), p_reason);
  return v_id;
end $$;
revoke all on function horsegpt.admin_add_knowledge(text, text, text, integer, text, text, jsonb, text, uuid) from public, anon;
grant execute on function horsegpt.admin_add_knowledge(text, text, text, integer, text, text, jsonb, text, uuid) to authenticated;
