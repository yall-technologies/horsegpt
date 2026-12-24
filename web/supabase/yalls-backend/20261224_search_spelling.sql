-- Close spellings for a horse or person search that found nothing (SAAS-216). Reads the name index that is already there.
-- Adds two functions; horsegpt_entity_search() and every record stay as they are.
begin;

-- The typed words put right from a list of close names, best first, or the closest whole name. At most three to try.
create or replace function horsegpt_read.spelling_fix(p_q text, p_names text[], p_min real)
returns text[] language sql immutable set search_path = '' as $$
  with q as (select horsegpt_read.ent_norm(p_q) q),
  names as (select horsegpt_read.ent_norm(x.n) n, x.at from unnest(p_names) with ordinality x(n, at)),
  words as (select n, at, string_to_array(n, ' ') w from names),
  -- every word of those names, and every two words next to each other, so "firewaterflit" can become "firewater flit"
  vocab as (
    select v, count(*) c from (
      select w[i] v from words, generate_subscripts(w, 1) i
      union all select w[i] || ' ' || w[i + 1] from words, generate_subscripts(w, 1) i where w[i + 1] is not null) x
    group by v),
  typed as (select t, i from q, unnest(string_to_array(q.q, ' ')) with ordinality x(t, i)),
  fixed as (
    select string_agg(coalesce(b.v, typed.t), ' ' order by typed.i) f from typed left join lateral (
      select vocab.v from vocab
      where public.similarity(typed.t, replace(vocab.v, ' ', '')) >= p_min
      order by vocab.v = typed.t desc, public.similarity(typed.t, replace(vocab.v, ' ', '')) desc,
               abs(length(vocab.v) - length(typed.t)), vocab.c desc, vocab.v
      limit 1) b on true),
  tries as (
    select n t, 1 o, at from names, q where replace(n, ' ', '') = replace(q.q, ' ', '')
    union all select n, case when array_length(string_to_array(n, ' '), 1) = array_length(string_to_array(q.q, ' '), 1) then 2 else 4 end, at
      from names, q where at = 1
    union all select f, 3, 1 from fixed)
  select coalesce(array_agg(x.t order by x.o, x.at), '{}') from (
    select t, min(o) o, min(at) at from tries, q where t <> '' and t <> q.q group by t order by 2, 3 limit 3) x
$$;

create or replace function public.horsegpt_spelling(p_key text, p_q text, p_min real default 0.3)
returns text[] language plpgsql stable security definer set search_path = '' as $$
declare q text := horsegpt_read.ent_norm(left(p_q, 80)); m real := least(greatest(coalesce(p_min, 0.3), 0.3), 0.9);
begin
  if not horsegpt_read.ok(p_key) then raise exception 'not allowed' using errcode = '42501'; end if;
  if q is null or length(q) < 3 then return '{}'; end if;
  return horsegpt_read.spelling_fix(q, array(
    select x.name_norm from (
      (select h.name_norm, h.results from horsegpt_read.ent_horse h where h.name_norm operator(public.%) q
         order by public.similarity(h.name_norm, q) desc, h.results desc nulls last limit 20)
      union all
      (select p.name_norm, p.results from horsegpt_read.ent_person p where p.name_norm operator(public.%) q
         order by public.similarity(p.name_norm, q) desc, p.results desc nulls last limit 20)) x
    where public.similarity(x.name_norm, q) >= m
    order by public.similarity(x.name_norm, q) desc, x.results desc nulls last limit 20), m);
end $$;

revoke all on function horsegpt_read.spelling_fix(text, text[], real) from public;
revoke all on function public.horsegpt_spelling(text, text, real) from public;
grant execute on function public.horsegpt_spelling(text, text, real) to anon, authenticated;
notify pgrst, 'reload schema';
commit;
