-- HorseGPT read-only horse lookup in yalls-backend (wrzrymnfrtfskgvzbkwh).
-- Adds: 1 small schema with 1 key table, and 3 read-only lookup functions.
-- Changes NO existing table, view, function, setting or row. Reads raw.allbreed_identity and raw.allbreed_pedigree only.

create schema horsegpt_read;                      -- private: not exposed, no access for anon/authenticated
revoke all on schema horsegpt_read from public;
create table horsegpt_read.access (key_hash text primary key, note text, created_at timestamptz not null default now());
alter table horsegpt_read.access enable row level security;  -- no policies: nobody but the functions can read it

create function horsegpt_read.ok(p_key text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from horsegpt_read.access a
                 where a.key_hash = encode(extensions.digest(coalesce(p_key, ''), 'sha256'), 'hex'));
$$;

-- 1) find horses by name (max 25)
create function public.horsegpt_horse_search(p_key text, p_q text)
returns table (horse_id text, name text, breed text, sex text, color text, foaled text, reg_no text, source_url text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not horsegpt_read.ok(p_key) then raise exception 'not allowed' using errcode = '42501'; end if;
  if char_length(btrim(coalesce(p_q, ''))) < 2 then return; end if;
  return query
    select i.horse_id, i.name, i.breed, i.sex, i.color, i.dob, i.reg_no, i.allbreed_url
    from raw.allbreed_identity i
    where i.name ilike '%' || replace(replace(btrim(p_q), '%', ''), '_', '') || '%'
    order by (upper(i.name) = upper(btrim(p_q))) desc, i.name
    limit 25;
end $$;

-- 2) one horse's pedigree (max 6 generations, max 130 rows)
create function public.horsegpt_horse_pedigree(p_key text, p_horse_id text)
returns table (gen text, path text, ancestor_name text, ancestor_breed text, ancestor_color text, ancestor_foaled text, ancestor_sex text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not horsegpt_read.ok(p_key) then raise exception 'not allowed' using errcode = '42501'; end if;
  return query
    select p.gen, p.path, p.ancestor_name, p.ancestor_breed, p.ancestor_color, p.ancestor_dob, p.ancestor_sex
    from raw.allbreed_pedigree p
    where p.horse_id = p_horse_id and char_length(p.path) <= 6
    order by char_length(p.path), p.path
    limit 130;
end $$;

-- 3) foals listed with this sire or dam (max 50)
create function public.horsegpt_horse_offspring(p_key text, p_parent_name text)
returns table (horse_id text, name text, breed text, foaled text, parent text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not horsegpt_read.ok(p_key) then raise exception 'not allowed' using errcode = '42501'; end if;
  return query
    select i.horse_id, i.name, i.breed, i.dob, p.path
    from raw.allbreed_pedigree p join raw.allbreed_identity i on i.horse_id = p.horse_id
    where p.path in ('S', 'D') and upper(p.ancestor_name) = upper(btrim(p_parent_name))
    order by i.dob desc nulls last, i.name
    limit 50;
end $$;

revoke all on function public.horsegpt_horse_search(text, text), public.horsegpt_horse_pedigree(text, text),
  public.horsegpt_horse_offspring(text, text) from public, anon, authenticated;
grant execute on function public.horsegpt_horse_search(text, text), public.horsegpt_horse_pedigree(text, text),
  public.horsegpt_horse_offspring(text, text) to anon;
-- Then one row goes into horsegpt_read.access: the SHA-256 hash of a new random key.
-- The key itself goes only into Vercel (sensitive env var), never in code, docs or chat.
