-- yalls-backend (wrzrymnfrtfskgvzbkwh): schema snapshot of the HorseGPT data schemas
-- horsegpt_read, barrel_db, prca_db, roping_db, equine_db, taken 2026-12-16 ~20:57Z with
-- pg_dump 17 --schema-only --no-owner (structure only, no rows, no passwords).
--
-- Why: many of these tables and views were made by direct psql runs from the MacBook load
-- scripts and were never saved as migration files. This file is the record in git of what
-- the live database looks like today, so later changes can be compared against it.
-- It is a RECORD, not something to run: running it on the live database would fail
-- (everything already exists). From now on every yalls-backend change goes in
-- web/supabase/registry/ as a dated file with an UNDO_ file beside it.
--
-- PostgreSQL database dump
--


-- Dumped from database version 17.12
-- Dumped by pg_dump version 17.11 (Homebrew)

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET transaction_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;

--
-- Name: barrel_db; Type: SCHEMA; Schema: -; Owner: -
--

CREATE SCHEMA barrel_db;


--
-- Name: equine_db; Type: SCHEMA; Schema: -; Owner: -
--

CREATE SCHEMA equine_db;


--
-- Name: horsegpt_read; Type: SCHEMA; Schema: -; Owner: -
--

CREATE SCHEMA horsegpt_read;


--
-- Name: prca_db; Type: SCHEMA; Schema: -; Owner: -
--

CREATE SCHEMA prca_db;


--
-- Name: roping_db; Type: SCHEMA; Schema: -; Owner: -
--

CREATE SCHEMA roping_db;


--
-- Name: row_status; Type: TYPE; Schema: equine_db; Owner: -
--

CREATE TYPE equine_db.row_status AS ENUM (
    'official',
    'community_pending',
    'community_approved',
    'rejected',
    'merged',
    'under_appeal'
);


--
-- Name: audit(); Type: FUNCTION; Schema: equine_db; Owner: -
--

CREATE FUNCTION equine_db.audit() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'equine_db'
    AS $$
begin
  insert into equine_db.audit_log(table_name,row_pk,action,old_row,new_row)
  values (tg_table_name, coalesce((to_jsonb(new)->>'id'),(to_jsonb(old)->>'id')), tg_op,
          case when tg_op <> 'INSERT' then to_jsonb(old) end, case when tg_op <> 'DELETE' then to_jsonb(new) end);
  return coalesce(new, old);
end $$;


--
-- Name: block_audit_change(); Type: FUNCTION; Schema: equine_db; Owner: -
--

CREATE FUNCTION equine_db.block_audit_change() RETURNS trigger
    LANGUAGE plpgsql
    SET search_path TO ''
    AS $$
begin raise exception 'audit_log is append-only'; end $$;


--
-- Name: norm(text); Type: FUNCTION; Schema: equine_db; Owner: -
--

CREATE FUNCTION equine_db.norm(t text) RETURNS text
    LANGUAGE sql IMMUTABLE
    SET search_path TO ''
    AS $$
  select nullif(regexp_replace(lower(trim(coalesce(t,''))),'[^a-z0-9]+',' ','g'),'') $$;


--
-- Name: try_date(text); Type: FUNCTION; Schema: equine_db; Owner: -
--

CREATE FUNCTION equine_db.try_date(t text) RETURNS date
    LANGUAGE sql IMMUTABLE
    SET search_path TO ''
    AS $$
  select case when t ~ '^\d{4}-\d{2}-\d{2}' then left(t,10)::date end $$;


--
-- Name: try_int(text); Type: FUNCTION; Schema: equine_db; Owner: -
--

CREATE FUNCTION equine_db.try_int(t text) RETURNS integer
    LANGUAGE sql IMMUTABLE
    SET search_path TO ''
    AS $_$
  select case when t ~ '^\s*[0-9]{1,6}\s*$' then trim(t)::int end $_$;


--
-- Name: try_jsonb(text); Type: FUNCTION; Schema: equine_db; Owner: -
--

CREATE FUNCTION equine_db.try_jsonb(t text) RETURNS jsonb
    LANGUAGE plpgsql IMMUTABLE
    SET search_path TO ''
    AS $$
begin return coalesce(nullif(t,'')::jsonb,'{}'::jsonb); exception when others then return jsonb_build_object('extra_raw',t); end $$;


--
-- Name: try_money(text); Type: FUNCTION; Schema: equine_db; Owner: -
--

CREATE FUNCTION equine_db.try_money(t text) RETURNS numeric
    LANGUAGE sql IMMUTABLE
    SET search_path TO ''
    AS $_$
  select equine_db.try_num(regexp_replace(coalesce(t,''),'[$€£ ]|USD|EUR|AUD|CAD','','g')) $_$;


--
-- Name: try_num(text); Type: FUNCTION; Schema: equine_db; Owner: -
--

CREATE FUNCTION equine_db.try_num(t text) RETURNS numeric
    LANGUAGE sql IMMUTABLE
    SET search_path TO ''
    AS $_$
  select case when t ~ '^\s*-?[0-9][0-9,]*(\.[0-9]+)?\s*$' then replace(trim(t),',','')::numeric end $_$;


--
-- Name: barrel_dupe(text, text, text, numeric); Type: FUNCTION; Schema: horsegpt_read; Owner: -
--

CREATE FUNCTION horsegpt_read.barrel_dupe(p_platform text, p_rider_key text, p_date text, p_payout numeric) RETURNS boolean
    LANGUAGE sql STABLE
    SET search_path TO ''
    AS $$
  select coalesce(p_platform in ('WPRA', 'wpra.com_archive') and coalesce(p_payout, 0) > 0 and exists (
    select 1 from barrel_db.results w
    where w.rider_key = p_rider_key and w.source_platform = 'wpra.com' and w.event_date = p_date and w.payout = p_payout), false) $$;


--
-- Name: business_name_is_person(text); Type: FUNCTION; Schema: horsegpt_read; Owner: -
--

CREATE FUNCTION horsegpt_read.business_name_is_person(p_name text) RETURNS boolean
    LANGUAGE sql IMMUTABLE
    SET search_path TO ''
    AS $_$
  select not (coalesce(p_name, '') ~* ('\m(farms?|ranch(es)?|stables?|equine|equestrian|equestre|ecuestre|horses?|pony|ponies|riding|training|trainers?'
      || '|feed|feeds|tack|vets?|veterinary|clinic|hospital|animal|llc|inc|ltd|co|company|corp|center|centre|arena|saddlery|saddles?|club'
      || '|association|assn|society|rodeo|rodeos|shows?|barns?|acres|stud|station|park|county|school|academy|lessons|boarding|outfitters?'
      || '|supply|supplies|store|shop|western|services?|enterprises?|livestock|cattle|quarters|performance|sales|hay|grain|agri|ag|co-op|coop'
      || '|trails?|camp|meadows?|creek|hills?|valley|river|ridge|springs?|oaks?|pines?|estates?|manor|hollow|fields?|pastures?|grove|woods'
      || '|lands?|mountain|lake|pond|view|haven|farrier|farriers|shoeing|dental|therapy|therapeutic|rescue|foundation|church|4-h|polo|hunt'
      || '|jumpers?|dressage|reining|cutting|barrels?|roping|eventing|carriage|driving|mules?|donkeys?|drafts?|livery|paddocks?|corral'
      || '|cowboys?|cowgirls?|ministry|ministries|team|group|studio|photography|design|insurance|transport|hauling|trailers?|bloodstock'
      || '|haras|criadero|hacienda|place|world|country|cutters|breeders?|productions?|events?|ventures?|holdings?|partners|bros|brothers'
      || '|sons|family|kennels?|mills?|milling|nursery|garden|tractor|equipment|hardware'
      || '|lp|llp|pllc|construct\w*|builders?|builds?|roof\w*|plumb\w*|electric\w*|solar|landscap\w*|renovations?|remodel\w*'
      || '|contractors?|contracting|concrete|paving|paint\w*|hvac|heating|cooling|air|homes?|custom|properties|realty|restoration'
      || '|fenc\w*|pools?|cabinets?|floor\w*|carpets?|appliances?|supercenter|industries|systems|solutions|mechanical|glass|doors?'
      || '|windows?|masonry|steel|signs?|lumber|tile|granite|stone|repairs?|associates|interiors?|exteriors?|excavat\w*|drywall'
      || '|insulation|irrigation|lawn|tree|generators?|energy|security|technologies|tech|investments?|works)\M')
    or coalesce(p_name, '') ~ '[&@0-9]' or coalesce(p_name, '') ~* '(^the |\.com\M| and )')
  and (coalesce(p_name, '') ~ '^(Dr\.? )?[A-Z][a-z''-]+( [A-Z]\.?)?( [A-Z][a-z]*\.?)? [A-Z][A-Za-z''-]+(,? (DVM|VMD|DVM, ?[A-Z]+|Jr\.?|Sr\.?|II|III))?$'
       or coalesce(p_name, '') ~ '^(Dr\.? )?[A-Z][a-z''-]+( [A-Z]\.?)? [A-Z][A-Za-z''-]+, '
       or coalesce(p_name, '') ~* '\m(dvm|vmd|retired)\M');
$_$;


--
-- Name: businesses_facets_trg(); Type: FUNCTION; Schema: horsegpt_read; Owner: -
--

CREATE FUNCTION horsegpt_read.businesses_facets_trg() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  perform horsegpt_read.refresh_business_facets();
  return null;
end $$;


--
-- Name: clean_url(text); Type: FUNCTION; Schema: horsegpt_read; Owner: -
--

CREATE FUNCTION horsegpt_read.clean_url(p_url text) RETURNS text
    LANGUAGE sql IMMUTABLE
    SET search_path TO ''
    AS $_$
  select case
    when btrim(coalesce(p_url, '')) ~* '^https://[^ @/]+(/[^ ]*)?$' then 'https://' || substr(btrim(p_url), 9)
    when btrim(coalesce(p_url, '')) ~* '^http://[^ @/]+(/[^ ]*)?$' then 'http://' || substr(btrim(p_url), 8)
    when btrim(coalesce(p_url, '')) ~* '^[a-z0-9-]+(\.[a-z0-9-]+)+(/[^ @]*)?$' then 'https://' || btrim(p_url)
  end;
$_$;


--
-- Name: d(text); Type: FUNCTION; Schema: horsegpt_read; Owner: -
--

CREATE FUNCTION horsegpt_read.d(p text) RETURNS date
    LANGUAGE sql IMMUTABLE
    SET search_path TO ''
    AS $_$
  select case when p ~ '^\d{4}-\d{2}-\d{2}$' then p::date end $_$;


--
-- Name: ent_city(text); Type: FUNCTION; Schema: horsegpt_read; Owner: -
--

CREATE FUNCTION horsegpt_read.ent_city(t text) RETURNS text
    LANGUAGE sql IMMUTABLE PARALLEL SAFE
    AS $$
  select case when t ~ ',' then nullif(btrim(split_part(t, ',', 1)),'') end $$;


--
-- Name: ent_disp(text); Type: FUNCTION; Schema: horsegpt_read; Owner: -
--

CREATE FUNCTION horsegpt_read.ent_disp(t text) RETURNS text
    LANGUAGE sql IMMUTABLE PARALLEL SAFE
    AS $$
  select case when t is null then null
         when t = upper(t) or t = lower(t) then regexp_replace(initcap(btrim(t)), '''S\M', '''s', 'g')
         else btrim(t) end $$;


--
-- Name: ent_dupbase(text); Type: FUNCTION; Schema: horsegpt_read; Owner: -
--

CREATE FUNCTION horsegpt_read.ent_dupbase(n text) RETURNS text
    LANGUAGE sql IMMUTABLE PARALLEL SAFE
    AS $_$
  select nullif(btrim(regexp_replace(regexp_replace(regexp_replace(' '||coalesce(n,'')||' ',
    ' (usa|us|can|aus|nz|bra|brz|ita|mex|gb|ire|fr|ger|arg|chi|jpn|saf) $', ' '),
    ' (jr|sr|ii|iii|iv) ', ' ', 'g'),
    ' ([a-z] )+', ' ', 'g')),'') $_$;


--
-- Name: ent_junk_horse_rule(text); Type: FUNCTION; Schema: horsegpt_read; Owner: -
--

CREATE FUNCTION horsegpt_read.ent_junk_horse_rule(p_name text) RETURNS text
    LANGUAGE sql IMMUTABLE
    SET search_path TO ''
    AS $_$
  select case
    when p_name is null or btrim(p_name) = '' then 'empty'
    when p_name ~* '(https?:|www\.|@[a-z0-9-]+\.|\.(com|net|org|pdf)\b)' then 'web address'
    when lower(regexp_replace(btrim(p_name), '[^A-Za-z ]', '', 'g')) in ('na','n a','horse','horses','scratch','scratched','null','none','unknown',
         'class','tba','tbd','total','totals','no name','unnamed','open','youth','senior','average','avg','name','rider','dns','dnf','nt','no time',
         'dq','disq','withdrawn','entry','entries','champion','reserve','result','results','pending','vacant','sold','rna','not sold','out')
      then 'placeholder word'
    when btrim(p_name) ~* '^[a-z]{0,2}-?\s?\d{4,}[a-z]?$' then 'registration number only'
    when btrim(p_name) ~ '^\d+(\.\d+)?\s*[–-]' and btrim(p_name) !~ '^(19|20)\d\d-[A-Za-z]' then 'spilled result line'
    when length(regexp_replace(p_name, '[^A-Za-z]', '', 'g')) < 2 then 'too short'
    when p_name ~ '\S\s{3,}\S' then 'spilled table row'
    when p_name ~* '\d\s*[dh]\s*-\s*\d+\s*(st|nd|rd|th)\b' then 'spilled result line'
    when p_name ~ '\d+(\.\d+)?"' or p_name ~ '\$\s?\d' then 'spilled result line'
    when p_name ~* '\m(open|youth|adult|senior|jackpot|series|futurity|derby|sidepot)\M.*\m\d[dh]\M' then 'spilled result line'
    when p_name ~* '\m\d[dh]\s+(barrels?|poles?|sidepot)\M' then 'spilled result line'
    when btrim(p_name) ~* '^united states' then 'team or country'
    when length(p_name) > 60 then 'too long'
  end
$_$;


--
-- Name: ent_junk_person_rule(text); Type: FUNCTION; Schema: horsegpt_read; Owner: -
--

CREATE FUNCTION horsegpt_read.ent_junk_person_rule(p_name text) RETURNS text
    LANGUAGE sql IMMUTABLE
    SET search_path TO ''
    AS $_$
  select case
    when p_name is null or btrim(p_name) = '' then 'empty'
    when p_name ~* '(https?:|www\.|@[a-z0-9-]+\.|\.(com|net|org|pdf)\b)' then 'web address'
    when btrim(p_name) ~ '^(-|–|—|#|\.|\*\*)' then 'spilled result line'
    when p_name ~ '\$\s?\d' or p_name ~ '\d+\.\d{2,3}\b' then 'spilled result line'
    when lower(regexp_replace(btrim(p_name), '[^A-Za-z ]', '', 'g')) in ('na','n a','total','totals','unknown','none','null','tba','tbd','rider',
         'owner','breeder','name','no name','vacant','open','youth','senior','average','agent','various','other','private','private treaty','sold','rna',
         'scratch','scratched','scratch scratch','no rider','tbd tbd','na na','unknown unknown','n a n a','non member','nonmember','member','horse','none none')
      then 'placeholder word'
    when p_name ~* '^vendor\s*\(' or p_name ~* '\(p\.s\.\)' then 'sale vendor line'
    when p_name ~ '\d{4,}' and btrim(p_name) !~ '^[^\d$]+\s\d{4}$' then 'number in name'
    when p_name ~* '\mseason\M' then 'heading'
    -- "Tx Brittany Pozzi Tonozzi - Lampasas": state code + name + hometown from incentive sheets (the clean name has its own page)
    when p_name ~ '^(AL|AK|AZ|AR|CA|CO|CT|DE|FL|GA|HI|ID|IL|IN|IA|KS|KY|LA|ME|MD|MA|MI|MN|MS|MO|MT|NE|NV|NH|NJ|NM|NY|NC|ND|OH|OK|OR|PA|RI|SC|SD|TN|TX|UT|VT|VA|WA|WV|WI|WY|AB|BC|SK|MB|ON)\s[A-Z][A-Za-z''. -]+\s-\s[A-Za-z .]+$'
         or p_name ~ '^(Al|Ak|Az|Ar|Ca|Co|Ct|De|Fl|Ga|Hi|Id|Il|In|Ia|Ks|Ky|La|Me|Md|Ma|Mi|Mn|Ms|Mo|Mt|Ne|Nv|Nh|Nj|Nm|Ny|Nc|Nd|Oh|Ok|Or|Pa|Ri|Sc|Sd|Tn|Tx|Ut|Vt|Va|Wa|Wv|Wi|Wy|Ab|Bc|Sk|Mb|On)\s[A-Z][A-Za-z''. -]+\s-\s[A-Za-z .]+$'
      then 'state and town in name'
    when length(regexp_replace(p_name, '[^A-Za-z]', '', 'g')) < 3 then 'too short'
    when p_name ~ '\S\s{3,}\S' and p_name ~ '\d' then 'spilled table row'
    when length(p_name) > 120 then 'too long'
  end
$_$;


--
-- Name: ent_norm(text); Type: FUNCTION; Schema: horsegpt_read; Owner: -
--

CREATE FUNCTION horsegpt_read.ent_norm(t text) RETURNS text
    LANGUAGE sql IMMUTABLE PARALLEL SAFE
    AS $$
  select nullif(btrim(regexp_replace(regexp_replace(
    translate(lower(coalesce(t,'')), 'àáâãäåçèéêëìíîïñòóôõöùúûüýÿ', 'aaaaaaceeeeiiiinooooouuuuyy'),
    '[^a-z0-9]+',' ','g'),'\s+',' ','g')),'') $$;


--
-- Name: ent_num(text); Type: FUNCTION; Schema: horsegpt_read; Owner: -
--

CREATE FUNCTION horsegpt_read.ent_num(t text) RETURNS numeric
    LANGUAGE sql IMMUTABLE PARALLEL SAFE
    AS $_$
  select case when regexp_replace(coalesce(t,''),'[$,\s]','','g') ~ '^\d{1,12}(\.\d+)?$' then regexp_replace(t,'[$,\s]','','g')::numeric end $_$;


--
-- Name: ent_okname(text); Type: FUNCTION; Schema: horsegpt_read; Owner: -
--

CREATE FUNCTION horsegpt_read.ent_okname(t text) RETURNS boolean
    LANGUAGE sql IMMUTABLE PARALLEL SAFE
    AS $$
  select t is not null and t !~ '@' and t !~ '\d{3}[-. )]*\d{3}[-. ]*\d{4}' and length(t) <= 100 $$;


--
-- Name: ent_pname(text); Type: FUNCTION; Schema: horsegpt_read; Owner: -
--

CREATE FUNCTION horsegpt_read.ent_pname(t text) RETURNS text
    LANGUAGE sql IMMUTABLE PARALLEL SAFE
    AS $$
  select case when horsegpt_read.ent_norm(t) is null
              or horsegpt_read.ent_norm(t) in ('unknown','unk','none','na','n a','nr','unnamed','no name','unregistered','tbd','unknown sire','unknown dam','not listed')
         then null else btrim(t) end $$;


--
-- Name: ent_refresh_stats(); Type: FUNCTION; Schema: horsegpt_read; Owner: -
--

CREATE FUNCTION horsegpt_read.ent_refresh_stats() RETURNS void
    LANGUAGE plpgsql
    SET search_path TO ''
    AS $$
begin
  update horsegpt_read.ent_stats set total = (select count(*) from horsegpt_read.ent_horse) where kind = 'horses';
  update horsegpt_read.ent_stats set total = (select count(*) from horsegpt_read.ent_horse where is_sire or sex = 'stallion') where kind = 'stallions';
  update horsegpt_read.ent_stats set total = (select count(*) from horsegpt_read.ent_horse where is_dam or sex = 'mare') where kind = 'mares';
  update horsegpt_read.ent_stats set total = (select count(*) from horsegpt_read.ent_person) where kind = 'people';
  update horsegpt_read.ent_stats set total = (select count(*) from horsegpt_read.ent_person where roles && array['rider','roper']) where kind = 'riders';
  update horsegpt_read.ent_stats set total = (select count(*) from horsegpt_read.ent_person where 'breeder' = any(roles)) where kind = 'breeders';
  update horsegpt_read.ent_stats set total = (select count(*) from horsegpt_read.ent_person where roles && array['owner','stallion_owner']) where kind = 'owners';
  update horsegpt_read.ent_stats set total = (select count(*) from horsegpt_read.ent_horse_person) where kind = 'links';
  update horsegpt_read.ent_stats set total = (select count(*) from horsegpt_read.ent_sale) where kind = 'sales';
  delete from horsegpt_read.ent_stats where kind in ('archived_horses','archived_people');
  insert into horsegpt_read.ent_stats (kind, total)
    select 'archived_horses', count(*) from horsegpt_read.ent_archive where tbl = 'ent_horse'
    union all select 'archived_people', count(*) from horsegpt_read.ent_archive where tbl = 'ent_person';
end $$;


--
-- Name: ent_rk(text); Type: FUNCTION; Schema: horsegpt_read; Owner: -
--

CREATE FUNCTION horsegpt_read.ent_rk(s text) RETURNS integer
    LANGUAGE sql IMMUTABLE PARALLEL SAFE
    AS $$
  select case s when 'barrel_horses' then 1 when 'results_money' then 2 when 'incentive_foals' then 3 when 'sale_results' then 4
    when 'produce_records' then 5 when 'nominated_foals' then 6 when 'roping' then 7 when 'equine' then 8 when 'allbreed' then 9 else 20 end $$;


--
-- Name: ent_sex(text); Type: FUNCTION; Schema: horsegpt_read; Owner: -
--

CREATE FUNCTION horsegpt_read.ent_sex(t text) RETURNS text
    LANGUAGE sql IMMUTABLE PARALLEL SAFE
    AS $$
  select case lower(btrim(coalesce(t,'')))
    when 'f' then 'mare' when 'f.' then 'mare' when 'female' then 'mare' when 'mare' then 'mare' when 'filly' then 'mare'
    when 'broodmare' then 'mare' when 'mare/filly' then 'mare' when 'female (as printed ''f'')' then 'mare'
    when 's' then 'stallion' when 'stallion' then 'stallion' when 'stud' then 'stallion' when 'stalliom' then 'stallion' when 'stallion/colt' then 'stallion'
    when 'g' then 'gelding' when 'gelding' then 'gelding'
    when 'c' then 'male' when 'colt' then 'male' when 'm' then 'male' when 'm.' then 'male' when 'male' then 'male'
    when 'h' then 'male' when 'h.' then 'male' when 'male (as printed ''m'')' then 'male'
    else null end $$;


--
-- Name: ent_srank(text); Type: FUNCTION; Schema: horsegpt_read; Owner: -
--

CREATE FUNCTION horsegpt_read.ent_srank(s text) RETURNS integer
    LANGUAGE sql IMMUTABLE PARALLEL SAFE
    AS $$
  select case s when 'barrel' then 1 when 'equine' then 2 when 'roping' then 3 when 'allbreed' then 4 when 'prca' then 3
    when 'incentive' then 5 when 'nominated' then 6 when 'sale' then 7 when 'brd' then 8 else 9 end $$;


--
-- Name: ent_state(text); Type: FUNCTION; Schema: horsegpt_read; Owner: -
--

CREATE FUNCTION horsegpt_read.ent_state(t text) RETURNS text
    LANGUAGE sql IMMUTABLE PARALLEL SAFE
    AS $_$
  select upper((regexp_match(t, ',\s*([A-Za-z]{2})\s*$'))[1]) $_$;


--
-- Name: ent_year(text); Type: FUNCTION; Schema: horsegpt_read; Owner: -
--

CREATE FUNCTION horsegpt_read.ent_year(t text) RETURNS integer
    LANGUAGE sql IMMUTABLE PARALLEL SAFE
    AS $$
  select case when t ~ '^\s*(19|20)\d\d' and substring(btrim(t) from 1 for 4)::int <= 2027 then substring(btrim(t) from 1 for 4)::int end $$;


--
-- Name: km(double precision, double precision, double precision, double precision); Type: FUNCTION; Schema: horsegpt_read; Owner: -
--

CREATE FUNCTION horsegpt_read.km(a_lat double precision, a_lng double precision, b_lat double precision, b_lng double precision) RETURNS double precision
    LANGUAGE sql IMMUTABLE PARALLEL SAFE
    SET search_path TO ''
    AS $$
  select 12742 * asin(sqrt(power(sin(radians(b_lat - a_lat) / 2), 2)
       + cos(radians(a_lat)) * cos(radians(b_lat)) * power(sin(radians(b_lng - a_lng) / 2), 2)))
$$;


--
-- Name: norm_name(text); Type: FUNCTION; Schema: horsegpt_read; Owner: -
--

CREATE FUNCTION horsegpt_read.norm_name(p text) RETURNS text
    LANGUAGE sql IMMUTABLE
    SET search_path TO ''
    AS $$
  select regexp_replace(regexp_replace(lower(coalesce(p, '')), '\m(llc|l\.l\.c|inc|co|corp|company|ltd|lp|the|and)\M', '', 'g'),
                        '[^a-z0-9]', '', 'g') $$;


--
-- Name: ok(text); Type: FUNCTION; Schema: horsegpt_read; Owner: -
--

CREATE FUNCTION horsegpt_read.ok(p_key text) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select exists (select 1 from horsegpt_read.access a
                 where a.key_hash = encode(extensions.digest(coalesce(p_key, ''), 'sha256'), 'hex'));
$$;


--
-- Name: ok_admin(text); Type: FUNCTION; Schema: horsegpt_read; Owner: -
--

CREATE FUNCTION horsegpt_read.ok_admin(p_key text) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select exists (select 1 from horsegpt_read.access a where a.can_admin
                 and a.key_hash = encode(extensions.digest(coalesce(p_key, ''), 'sha256'), 'hex'));
$$;


--
-- Name: q(text); Type: FUNCTION; Schema: horsegpt_read; Owner: -
--

CREATE FUNCTION horsegpt_read.q(p text) RETURNS text
    LANGUAGE sql IMMUTABLE
    SET search_path TO ''
    AS $$
  select lower(btrim(regexp_replace(replace(replace(coalesce(p, ''), '%', ''), '_', ''), '\s+', ' ', 'g'))) $$;


--
-- Name: refresh_business_facets(); Type: FUNCTION; Schema: horsegpt_read; Owner: -
--

CREATE FUNCTION horsegpt_read.refresh_business_facets() RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  perform pg_advisory_xact_lock(hashtext('horsegpt_read.business_facet_counts'));
  delete from horsegpt_read.business_facet_counts;
  insert into horsegpt_read.business_facet_counts (ord, facet, value, n)
  select row_number() over (), f.facet, f.value, f.n from (
    select 'state'::text as facet, b.state as value, count(*) as n from horsegpt_read.businesses b where not b.hidden and b.state is not null group by b.state
    union all
    select 'kind', b.page_kind, count(*) from horsegpt_read.businesses b where not b.hidden group by b.page_kind
    union all
    select 'group', b.listing_group, count(*) from horsegpt_read.businesses b where not b.hidden group by b.listing_group
    union all
    select 'discipline', d, count(*) from horsegpt_read.businesses b, unnest(b.disciplines) d where not b.hidden group by d
    union all
    select 'breed', x, count(*) from horsegpt_read.businesses b, unnest(b.breeds) x where not b.hidden group by x
    union all
    select 'service', s, count(*) from horsegpt_read.businesses b, unnest(b.services) s where not b.hidden group by s
    union all
    select 'type', b.main_type, count(*) from horsegpt_read.businesses b where not b.hidden group by b.main_type
    union all
    select 'type_any', t, count(*) from horsegpt_read.businesses b, unnest(b.type_tags || b.main_type) t where not b.hidden group by t
    union all
    select 'total', 'shown', count(*) from horsegpt_read.businesses b where not b.hidden
    union all
    select 'total', 'hidden', count(*) from horsegpt_read.businesses b where b.hidden
    union all
    select 'total', 'rated', count(*) from horsegpt_read.businesses b where not b.hidden and b.google_rating is not null
    union all
    select 'total', 'closed', count(*) from horsegpt_read.businesses b where not b.hidden and b.closed
  ) f;
end $$;


--
-- Name: refresh_results_coverage(); Type: FUNCTION; Schema: horsegpt_read; Owner: -
--

CREATE FUNCTION horsegpt_read.refresh_results_coverage() RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  truncate horsegpt_read.results_coverage_by_source;

  -- equine_db: every discipline except barrels/PRCA/roping owners (no overlap with prca_db: sources are ipra/nira/cpra/abcra)
  insert into horsegpt_read.results_coverage_by_source(discipline_id, source_db, source_table, rows, events, first_year, last_year)
  select r.discipline_id, 'equine_db', 'results', count(*), count(distinct r.event_id), min(e.year), max(e.year)
  from equine_db.results r left join equine_db.events e on e.id = r.event_id
  where r.status::text not in ('rejected','community_pending','under_appeal') and r.discipline_id is not null
  group by r.discipline_id;

  -- barrel_db.results: all barrel rows EXCEPT the two copies already counted elsewhere
  --   source_view 'fact_runs'  = copy of prca_db.runs GB (93,058 rows)
  --   source_view 'abcra_apra' = copy of equine_db raw_abcra_apra rows
  insert into horsegpt_read.results_coverage_by_source(discipline_id, source_db, source_table, rows, events, first_year, last_year)
  select 'barrel_racing', 'barrel_db', 'results', count(*), count(distinct coalesce(source_platform,'')||':'||coalesce(source_event_id, event_name||event_date)),
         min(case when event_date ~ '^\d{4}' then left(event_date,4)::int end),
         max(case when event_date ~ '^\d{4}' then left(event_date,4)::int end)
  from barrel_db.results
  where coalesce(source_view,'') not in ('fact_runs','abcra_apra');

  -- prca_db: runs (2024-27) + history_results (older seasons); team roping runs split by role
  insert into horsegpt_read.results_coverage_by_source(discipline_id, source_db, source_table, rows, events, first_year, last_year)
  with d(code, id) as (values ('TR','team_roping'),('TD','tie_down_roping'),('LB','breakaway_roping'),('SR','steer_roping'),
       ('SW','steer_wrestling'),('BB','bareback'),('SB','saddle_bronc'),('BR','bull_riding'),('GB','barrel_racing'))
  select x.id, 'prca_db', x.t, count(*), count(distinct x.rodeo_id), min(x.season), max(x.season)
  from (
    select case when r.event_code='TR' and r.role like 'HEADER%' then 'team_roping_heading'
                when r.event_code='TR' and r.role like 'HEELER%' then 'team_roping_heeling' else d.id end id,
           'runs' t, r.rodeo_id, r.season
    from prca_db.runs r join d on d.code = r.event_code
    union all
    select d.id, 'history_results', h.rodeo_id, h.season
    from prca_db.history_results h join d on d.code = h.event_code
  ) x group by x.id, x.t;

  -- roping_db: non-PRCA roping sources (same rules as roping_db.equine_results_map)
  insert into horsegpt_read.results_coverage_by_source(discipline_id, source_db, source_table, rows, events, first_year, last_year)
  select id, 'roping_db', t, count(*), count(distinct ev), min(y), max(y) from (
    select 'breakaway_roping' id, 'wpra_breakaway' t, w.wpra_rodeo_id::text ev, nullif(left(regexp_replace(w.season::text,'\D','','g'),4),'')::int y from roping_db.wpra_breakaway w
    union all select case when coalesce(x.heeler,'')<>'' then 'team_roping_heading' else 'team_roping' end, 'riata_results', x.year||':'||x.event, nullif(left(regexp_replace(x.year::text,'\D','','g'),4),'')::int from roping_db.riata_results x
    union all select 'team_roping_heeling', 'riata_results', x.year||':'||x.event, nullif(left(regexp_replace(x.year::text,'\D','','g'),4),'')::int from roping_db.riata_results x where coalesce(x.heeler,'')<>''
    union all select case when g.class_name ~* 'tie|calf' then 'tie_down_roping' when g.class_name ~* 'breakaway' then 'breakaway_roping'
                          when g.class_name ~* 'head' then 'team_roping_heading' when g.class_name ~* 'heel' then 'team_roping_heeling' else 'team_roping' end,
                     'gbf_results', g.year||':'||g.event, nullif(left(regexp_replace(g.year::text,'\D','','g'),4),'')::int from roping_db.gbf_results g
    union all select 'team_roping_heading', 'jackpot_results', j.association||':'||j.event_id, null::int from roping_db.jackpot_results j
    union all select 'team_roping_heeling', 'jackpot_results', j.association||':'||j.event_id, null::int from roping_db.jackpot_results j
  ) u group by id, t;

  -- Rollups for umbrella disciplines (kept apart: source_db = 'rollup', never added to rows_direct)
  insert into horsegpt_read.results_coverage_by_source(discipline_id, source_db, source_table, rows, events, first_year, last_year)
  select 'racing', 'rollup', 'all racing_* disciplines', coalesce(sum(rows),0), sum(events), min(first_year), max(last_year)
  from horsegpt_read.results_coverage_by_source where discipline_id like 'racing\_%' and source_db <> 'rollup';
  insert into horsegpt_read.results_coverage_by_source(discipline_id, source_db, source_table, rows, events, first_year, last_year)
  select 'rodeo', 'rollup', 'all rodeo event disciplines', coalesce(sum(c.rows),0), sum(c.events), min(c.first_year), max(c.last_year)
  from horsegpt_read.results_coverage_by_source c join equine_db.disciplines k on k.id = c.discipline_id
  where c.source_db <> 'rollup' and k.id <> 'rodeo' and k.family in ('rodeo_timed','rodeo_rough_stock');
  insert into horsegpt_read.results_coverage_by_source(discipline_id, source_db, source_table, rows, events, first_year, last_year)
  select 'youth_rodeo', 'rollup', 'equine_db rows from college/high school/junior rodeo sources', count(*), count(distinct r.event_id), min(e.year), max(e.year)
  from equine_db.results r join equine_db.sources so on so.id = r.source_id left join equine_db.events e on e.id = r.event_id
  where so.slug ~* '^(nira|nhsra|njhra|youth|hs_|college)' and r.status::text not in ('rejected','community_pending','under_appeal');
end $$;


--
-- Name: refresh_summaries(); Type: FUNCTION; Schema: horsegpt_read; Owner: -
--

CREATE FUNCTION horsegpt_read.refresh_summaries() RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $_$
begin
  truncate horsegpt_read.barrel_events;
  insert into horsegpt_read.barrel_events
  select r.source_event_id, max(r.event_name), min(horsegpt_read.d(r.event_date)), max(r.city), max(r.state),
         max(r.source_platform), count(*),
         sum(r.payout) filter (where not horsegpt_read.barrel_dupe(r.source_platform, r.rider_key, r.event_date, r.payout)),
         max(r.source_url)
  from barrel_db.results r where r.source_event_id is not null group by r.source_event_id;

  truncate horsegpt_read.leaderboards;
  -- PRCA world standings as published, one board per event (prca_gb = barrels, prca_tr = team roping, ...).
  insert into horsegpt_read.leaderboards
  select distinct on (s.event_code, s.season, s.rank) 'prca_' || lower(s.event_code), s.season, s.rank, 'rider', 'prca',
         regexp_replace(s.contestant_id, '\.0$', ''), s.contestant_name, s.hometown, s.earnings, null
  from prca_db.world_standings s where s.rank is not null and s.contestant_name is not null
  order by s.event_code, s.season, s.rank, s.earnings desc nulls last;
  -- WPRA (20261216n part A, B) + barrel horses by WPRA season (part C).
truncate horsegpt_read.wpra_season_money;
insert into horsegpt_read.wpra_season_money (season, rider_norm, rider, money, results)
select season, rider_norm, max(rider), sum(payoff), count(*)
from (select horsegpt_read.season_for('wpra', horsegpt_read.d(p.start_date), p.rodeo_label, p.sanction_kind) season,
             p.rider_norm, p.rider, p.payoff
      from barrel_db.wpra_placings p, horsegpt_read.season_rules r
      where r.assoc = 'wpra' and p.payoff > 0 and p.rider_norm is not null
        and coalesce(p.class_name,'') !~* coalesce(r.exclude_class_regex, '^$x')
        and (coalesce(p.place,'') <> '' or coalesce(p.class_name,'') ~* coalesce(r.unplaced_counts_regex, '^$x'))) w
where season is not null group by season, rider_norm;
-- Official figures beside ours (riders with no rows of ours get a row too).
insert into horsegpt_read.wpra_season_money (season, rider_norm, rider, money, results, official_rank, official_money)
select o.season, o.rider_norm, o.name, null, null, o.rank, o.money from barrel_db.wpra_world_standings o
where o.rider_norm is not null
on conflict (season, rider_norm) do update set official_rank = excluded.official_rank, official_money = excluded.official_money;

-- B. wpra_barrels board: official standings where published, else our sum (top 100).
delete from horsegpt_read.leaderboards where board = 'wpra_barrels';
insert into horsegpt_read.leaderboards
select 'wpra_barrels', o.season, o.rank, 'rider', 'barrel', o.rider_norm, o.name, o.hometown, o.money, m.results
from barrel_db.wpra_world_standings o
left join horsegpt_read.wpra_season_money m on m.season = o.season and m.rider_norm = o.rider_norm
where o.rank <= 100
on conflict do nothing;
insert into horsegpt_read.leaderboards
select 'wpra_barrels', season, rk, 'rider', 'barrel', rider_norm, rider, null, money, results from (
  select m.*, row_number() over (partition by season order by money desc, rider_norm)::int rk
  from horsegpt_read.wpra_season_money m
  where m.money is not null and m.season not in (select distinct season from barrel_db.wpra_world_standings)) x
where rk <= 100
on conflict do nothing;

-- C. barrel_horses board by WPRA season window (all barrel sources count; NFR to the season that just ended).
delete from horsegpt_read.leaderboards where board = 'barrel_horses';
insert into horsegpt_read.leaderboards
select 'barrel_horses', yr, rk, 'horse', 'barrel', horse_key, coalesce(horse, horse_key), null, money, n from (
  select yr, horse_key, max(horse_name) horse, sum(payout) money, count(*) n,
         row_number() over (partition by yr order by sum(payout) desc, horse_key)::int rk
  from (select horsegpt_read.season_for('wpra', horsegpt_read.d(r.event_date), r.event_name, 'all') yr,
               r.horse_key, r.horse_name, r.payout
        from barrel_db.results r
        where r.horse_key is not null and r.payout > 0 and horsegpt_read.d(r.event_date) is not null
          and not horsegpt_read.barrel_dupe(r.source_platform, r.rider_key, r.event_date, r.payout)) b
  where yr is not null group by yr, horse_key) x
where rk <= 100
on conflict do nothing;
  -- Every other discipline: money won per horse per year (eq_reining, eq_cutting, eq_racing_tb, ...). Top 100.
  insert into horsegpt_read.leaderboards
  select 'eq_' || discipline_id, yr, rk, 'horse', 'equine', horse_id::text, horse, null, money, n from (
    select r.discipline_id, e.year yr, r.horse_id, max(coalesce(h.name, r.horse_name_raw)) horse, sum(r.payout) money, count(*) n,
           row_number() over (partition by r.discipline_id, e.year order by sum(r.payout) desc, r.horse_id)::int rk
    from equine_db.results r join equine_db.events e on e.id = r.event_id left join equine_db.horses h on h.id = r.horse_id
    where r.horse_id is not null and r.payout > 0 and e.year is not null and r.status::text <> 'rejected'
    group by r.discipline_id, e.year, r.horse_id) x
  where rk <= 100;

  truncate horsegpt_read.discipline_counts;
  insert into horsegpt_read.discipline_counts
  select d.id, d.name, d.family,
         coalesce(c.n, 0) + case d.id when 'barrel_racing' then (select count(*) from barrel_db.results) else 0 end
           + coalesce(p.n, 0),
         coalesce(c.ev, 0), c.y0, c.y1
  from equine_db.disciplines d
  left join (select r.discipline_id, count(*) n, count(distinct r.event_id) ev, min(e.year) y0, max(e.year) y1
             from equine_db.results r left join equine_db.events e on e.id = r.event_id group by 1) c on c.discipline_id = d.id
  left join (select case event_code when 'GB' then 'barrel_racing' when 'TR' then 'team_roping' when 'TD' then 'tie_down_roping'
                    when 'LB' then 'breakaway_roping' when 'SR' then 'steer_roping' when 'SW' then 'steer_wrestling'
                    when 'BB' then 'bareback' when 'SB' then 'saddle_bronc' when 'BR' then 'bull_riding' end id, count(*) n
             from (select event_code from prca_db.runs union all select event_code from prca_db.history_results) u group by 1) p on p.id = d.id
  where d.status::text <> 'rejected' and d.merged_into is null;
end $_$;


--
-- Name: resolve_listing(text); Type: FUNCTION; Schema: horsegpt_read; Owner: -
--

CREATE FUNCTION horsegpt_read.resolve_listing(p_slug text) RETURNS text
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO ''
    AS $$
  select coalesce(
    (select m.keep_id from horsegpt_read.businesses d join horsegpt_read.listing_merge m on m.dup_id = d.listing_id
      where d.slug = p_slug or d.listing_id = p_slug limit 1),
    (select b.listing_id from horsegpt_read.businesses b where b.slug = p_slug or b.listing_id = p_slug limit 1)) $$;


--
-- Name: season_for(text, date, text, text); Type: FUNCTION; Schema: horsegpt_read; Owner: -
--

CREATE FUNCTION horsegpt_read.season_for(p_assoc text, p_start date, p_label text, p_kind text) RETURNS integer
    LANGUAGE sql STABLE
    SET search_path TO ''
    AS $$
  select case
    when p_start is null then null
    when not r.count_jackpots and coalesce(p_kind,'') ilike 'jackpot%' then null
    else
      (extract(year from p_start)::int
        + case when r.season_start_mmdd <> '01-01' and to_char(p_start,'MM-DD') >= r.season_start_mmdd then 1 else 0 end)
      - case when r.nfr_counts_to = 'ending' and exists (
                 select 1 from horsegpt_read.season_event_rules e
                 where e.assoc = p_assoc and e.match_kind = 'nfr' and p_label ilike e.label_like
                   and extract(month from p_start) between e.month_from and e.month_to)
             then 1 else 0 end
  end
  from horsegpt_read.season_rules r where r.assoc = p_assoc
$$;


--
-- Name: sync_member_results(jsonb); Type: FUNCTION; Schema: horsegpt_read; Owner: -
--

CREATE FUNCTION horsegpt_read.sync_member_results(p_rows jsonb) RETURNS integer
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  v_src bigint; r jsonb; v_ev bigint; v_status equine_db.row_status; v_changed int := 0; v_n int;
begin
  select id into v_src from equine_db.sources where slug = 'horsegpt_member_uploads';
  for r in select * from jsonb_array_elements(p_rows) loop
    v_status := (case r->>'status' when 'approved' then 'community_approved'
                                   when 'rejected' then 'rejected' else 'community_pending' end)::equine_db.row_status;
    if v_status = 'community_approved' then
      insert into equine_db.events(source_key, name, city, start_date, year, discipline_ids, source_id, source_url, status, trust_level, extra)
      values ('member:' || (r->>'discipline_id') || ':' || (r->>'event_date') || ':' || lower(btrim(r->>'event_name')),
              r->>'event_name', r->>'location', (r->>'event_date')::date, extract(year from (r->>'event_date')::date)::int,
              array[r->>'discipline_id'], v_src, r->>'source_url', 'community_approved', (r->>'trust_level')::smallint,
              jsonb_build_object('from', 'horsegpt member upload'))
      on conflict (source_key) do update set status = 'community_approved'
      returning id into v_ev;
      insert into equine_db.results(source_row_key, event_id, discipline_id, horse_name_raw, rider_name_raw, owner_name_raw,
              place, place_raw, payout, row_type, source_id, source_url, status, trust_level, extra)
      values ('member:' || (r->>'id'), v_ev, r->>'discipline_id', r->>'horse_name', r->>'rider_name', r->>'extra_person',
              (r->>'place')::int, r->>'place', (r->>'money')::numeric, 'result', v_src, r->>'source_url', v_status,
              (r->>'trust_level')::smallint,
              jsonb_build_object('upload_id', r->>'id', 'class_name', r->>'class_name', 'score_text', r->>'score_text',
                                 'source_note', r->>'source_note', 'member_status', r->>'status', 'reviewed_at', r->>'reviewed_at'))
      on conflict (source_row_key) do update set status = excluded.status, extra = excluded.extra,
              trust_level = excluded.trust_level, source_url = excluded.source_url
      where equine_db.results.status is distinct from excluded.status;
      get diagnostics v_n = row_count; v_changed := v_changed + v_n;
    else
      update equine_db.results set status = v_status,
             extra = extra || jsonb_build_object('member_status', r->>'status', 'reviewed_at', r->>'reviewed_at')
       where source_row_key = 'member:' || (r->>'id') and status is distinct from v_status;
      get diagnostics v_n = row_count; v_changed := v_changed + v_n;
    end if;
  end loop;
  return v_changed;
end $$;


--
-- Name: w4_money(text); Type: FUNCTION; Schema: horsegpt_read; Owner: -
--

CREATE FUNCTION horsegpt_read.w4_money(p text) RETURNS numeric
    LANGUAGE sql IMMUTABLE
    AS $_$
  select case when regexp_replace(coalesce(p, ''), '[$, ]|USD|EUR', '', 'g') ~ '^[0-9]{1,12}(\.[0-9]{1,2})?$'
              then regexp_replace(p, '[$, ]|USD|EUR', '', 'g')::numeric end;
$_$;


--
-- Name: w4_q(text, integer); Type: FUNCTION; Schema: horsegpt_read; Owner: -
--

CREATE FUNCTION horsegpt_read.w4_q(p text, p_max integer DEFAULT 80) RETURNS text
    LANGUAGE sql IMMUTABLE
    AS $$
  select left(btrim(translate(coalesce(p, ''), '%_\', '')), p_max);
$$;


--
-- Name: w4_refresh(); Type: FUNCTION; Schema: horsegpt_read; Owner: -
--

CREATE FUNCTION horsegpt_read.w4_refresh() RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
begin
  refresh materialized view concurrently horsegpt_read.w4_enrollments;
  refresh materialized view concurrently horsegpt_read.w4_program_discipline;
  refresh materialized view concurrently horsegpt_read.w4_foals;
  refresh materialized view concurrently horsegpt_read.w4_payouts;
  refresh materialized view concurrently horsegpt_read.w4_program_stats;
  refresh materialized view concurrently horsegpt_read.w4_sale_catalogs;
end $$;


--
-- Name: w4_yr(text); Type: FUNCTION; Schema: horsegpt_read; Owner: -
--

CREATE FUNCTION horsegpt_read.w4_yr(p text) RETURNS integer
    LANGUAGE sql IMMUTABLE
    AS $_$
  select case when p ~ '^\s*(19[5-9][0-9]|20[0-9]{2})([^0-9]|$)'
              then substring(p from '^\s*(19[5-9][0-9]|20[0-9]{2})')::int end;
$_$;


SET default_tablespace = '';

SET default_table_access_method = heap;

--
-- Name: bbr_results_stage; Type: TABLE; Schema: barrel_db; Owner: -
--

CREATE TABLE barrel_db.bbr_results_stage (
    source_event_id text,
    source_url text,
    class text,
    contestant text,
    hometown text,
    bbr_no text,
    time_s numeric,
    points numeric,
    amt_won numeric,
    pulled_at timestamp with time zone DEFAULT now()
);
ALTER TABLE ONLY barrel_db.bbr_results_stage ALTER COLUMN source_event_id SET (pg_attver=85724688832);
ALTER TABLE ONLY barrel_db.bbr_results_stage ALTER COLUMN source_url SET (pg_attver=85724688832);
ALTER TABLE ONLY barrel_db.bbr_results_stage ALTER COLUMN class SET (pg_attver=85724688832);
ALTER TABLE ONLY barrel_db.bbr_results_stage ALTER COLUMN contestant SET (pg_attver=85724688832);
ALTER TABLE ONLY barrel_db.bbr_results_stage ALTER COLUMN hometown SET (pg_attver=85724688832);
ALTER TABLE ONLY barrel_db.bbr_results_stage ALTER COLUMN bbr_no SET (pg_attver=85724688832);
ALTER TABLE ONLY barrel_db.bbr_results_stage ALTER COLUMN time_s SET (pg_attver=85724688832);
ALTER TABLE ONLY barrel_db.bbr_results_stage ALTER COLUMN points SET (pg_attver=85724688832);
ALTER TABLE ONLY barrel_db.bbr_results_stage ALTER COLUMN amt_won SET (pg_attver=85724688832);
ALTER TABLE ONLY barrel_db.bbr_results_stage ALTER COLUMN pulled_at SET (pg_attver=85724688832);


--
-- Name: bhn_top_placings; Type: TABLE; Schema: barrel_db; Owner: -
--

CREATE TABLE barrel_db.bhn_top_placings (
    url text,
    title text,
    post_date text,
    section text,
    rider text,
    horse text,
    time_sec text,
    money_usd text,
    raw_line text,
    loaded_at timestamp with time zone DEFAULT now()
);
ALTER TABLE ONLY barrel_db.bhn_top_placings ALTER COLUMN url SET (pg_attver=73125831144);
ALTER TABLE ONLY barrel_db.bhn_top_placings ALTER COLUMN title SET (pg_attver=73125831144);
ALTER TABLE ONLY barrel_db.bhn_top_placings ALTER COLUMN post_date SET (pg_attver=73125831144);
ALTER TABLE ONLY barrel_db.bhn_top_placings ALTER COLUMN section SET (pg_attver=73125831144);
ALTER TABLE ONLY barrel_db.bhn_top_placings ALTER COLUMN rider SET (pg_attver=73125831144);
ALTER TABLE ONLY barrel_db.bhn_top_placings ALTER COLUMN horse SET (pg_attver=73125831144);
ALTER TABLE ONLY barrel_db.bhn_top_placings ALTER COLUMN time_sec SET (pg_attver=73125831144);
ALTER TABLE ONLY barrel_db.bhn_top_placings ALTER COLUMN money_usd SET (pg_attver=73125831144);
ALTER TABLE ONLY barrel_db.bhn_top_placings ALTER COLUMN raw_line SET (pg_attver=73125831144);
ALTER TABLE ONLY barrel_db.bhn_top_placings ALTER COLUMN loaded_at SET (pg_attver=73125831144);


--
-- Name: dc2025_sheet_rows; Type: TABLE; Schema: barrel_db; Owner: -
--

CREATE TABLE barrel_db.dc2025_sheet_rows (
    sheet_id text,
    sheet_title text,
    tab text,
    row_no integer,
    header_json jsonb,
    cells_json jsonb,
    loaded_at timestamp with time zone DEFAULT now()
);
ALTER TABLE ONLY barrel_db.dc2025_sheet_rows ALTER COLUMN sheet_id SET (pg_attver=67377344136);
ALTER TABLE ONLY barrel_db.dc2025_sheet_rows ALTER COLUMN sheet_title SET (pg_attver=67377344136);
ALTER TABLE ONLY barrel_db.dc2025_sheet_rows ALTER COLUMN tab SET (pg_attver=67377344136);
ALTER TABLE ONLY barrel_db.dc2025_sheet_rows ALTER COLUMN row_no SET (pg_attver=67377344136);
ALTER TABLE ONLY barrel_db.dc2025_sheet_rows ALTER COLUMN header_json SET (pg_attver=67377344136);
ALTER TABLE ONLY barrel_db.dc2025_sheet_rows ALTER COLUMN cells_json SET (pg_attver=67377344136);
ALTER TABLE ONLY barrel_db.dc2025_sheet_rows ALTER COLUMN loaded_at SET (pg_attver=67377344136);


--
-- Name: dc2025_all_runs; Type: VIEW; Schema: barrel_db; Owner: -
--

CREATE VIEW barrel_db.dc2025_all_runs AS
 WITH kv AS (
         SELECT DISTINCT ON (s.sheet_id, s.tab, s.row_no, (lower(TRIM(BOTH FROM hh.h)))) s.sheet_id,
            s.tab,
            s.row_no,
            lower(TRIM(BOTH FROM hh.h)) AS k,
            cc.x
           FROM barrel_db.dc2025_sheet_rows s,
            (LATERAL jsonb_array_elements_text(s.header_json) WITH ORDINALITY hh(h, i)
             JOIN LATERAL jsonb_array_elements_text(s.cells_json) WITH ORDINALITY cc(x, j) ON ((hh.i = cc.j)))
          WHERE (TRIM(BOTH FROM hh.h) <> ''::text)
          ORDER BY s.sheet_id, s.tab, s.row_no, (lower(TRIM(BOTH FROM hh.h))), hh.i
        ), o AS (
         SELECT kv.sheet_id,
            kv.tab,
            kv.row_no,
            jsonb_object_agg(kv.k, kv.x) AS o
           FROM kv
          GROUP BY kv.sheet_id, kv.tab, kv.row_no
        )
 SELECT sheet_id,
    tab,
        CASE
            WHEN (tab ~* 'pole'::text) THEN 'Poles'::text
            ELSE 'Barrels'::text
        END AS discipline,
        CASE
            WHEN (tab ~* '^tc|taylor'::text) THEN 'Taylor County'::text
            WHEN (tab ~* 'kkrfv'::text) THEN 'KKRFV'::text
            WHEN (tab ~* 'futurity'::text) THEN 'DC Futurity'::text
            WHEN (tab ~* 'derby'::text) THEN 'DC Derby'::text
            WHEN (tab ~* 'warm|slack draw|evening|^results$'::text) THEN 'Warm-Up'::text
            ELSE 'DC Open / Section'::text
        END AS race,
    row_no,
    (o ->> 'owner name'::text) AS owner,
    COALESCE((o ->> 'rider name'::text), (o ->> 'rider'::text)) AS rider,
    COALESCE((o ->> 'horse name'::text), (o ->> 'horse'::text)) AS horse,
    COALESCE((o ->> 'sire name'::text), (o ->> 'sire'::text)) AS sire,
    COALESCE((o ->> 'place'::text), (o ->> 'placement'::text)) AS place,
    COALESCE((o ->> 'run time'::text), (o ->> 'time'::text), (o ->> 'average'::text)) AS time_raw,
        CASE
            WHEN (replace(replace(COALESCE((o ->> 'money won'::text), (o ->> 'money won'::text), (o ->> 'payout'::text)), '$'::text, ''::text), ','::text, ''::text) ~ '^[0-9]+(\.[0-9]+)?$'::text) THEN round((replace(replace(COALESCE((o ->> 'money won'::text), (o ->> 'payout'::text)), '$'::text, ''::text), ','::text, ''::text))::numeric, 2)
            ELSE NULL::numeric
        END AS money_won
   FROM o
  WHERE (COALESCE((o ->> 'horse name'::text), (o ->> 'horse'::text), ''::text) !~* '^\s*(scratch|hole|horse name)?\s*$'::text);


--
-- Name: dc2025_results; Type: VIEW; Schema: barrel_db; Owner: -
--

CREATE VIEW barrel_db.dc2025_results AS
 WITH r AS (
         SELECT s.sheet_id,
            s.tab,
            s.row_no,
            s.cells_json AS c,
            ( SELECT jsonb_object_agg(TRIM(BOTH FROM hh.h), cc.x) AS jsonb_object_agg
                   FROM (jsonb_array_elements_text(s.header_json) WITH ORDINALITY hh(h, i)
                     JOIN jsonb_array_elements_text(s.cells_json) WITH ORDINALITY cc(x, j) ON ((hh.i = cc.j)))
                  WHERE (TRIM(BOTH FROM hh.h) <> ''::text)) AS o
           FROM barrel_db.dc2025_sheet_rows s
          WHERE (((s.sheet_id = '1Ab0Ux3UfyaK0q4gq2B1eQot7Ev0fX2gnE28a0sMUcd0'::text) AND (s.tab = ANY (ARRAY['DC FUTURITY Go 1 Draw'::text, 'DC Futurity Go2'::text, 'DC FUTURITY Average'::text]))) OR ((s.sheet_id = '1isrP066X6QgtsF_jnHZaOyrJwwuvu3LKKtfKKtSB6Wc'::text) AND (s.tab = ANY (ARRAY['DC DERBY Go 1 Draw'::text, 'DC DERBY Go 2 Draw'::text, 'DC DERBY Average'::text]))))
        ), t AS (
         SELECT r.sheet_id,
            r.tab,
            r.row_no,
                CASE
                    WHEN (r.tab ~~* '%futurity%'::text) THEN 'Futurity'::text
                    ELSE 'Derby'::text
                END AS class_name,
                CASE
                    WHEN (r.tab ~~* '%average%'::text) THEN 'Average'::text
                    WHEN (r.tab ~~* '%go 1%'::text) THEN 'Go 1'::text
                    ELSE 'Go 2'::text
                END AS round,
                CASE
                    WHEN (r.tab = 'DC DERBY Go 1 Draw'::text) THEN (r.c ->> 2)
                    ELSE (r.o ->> 'Owner Name'::text)
                END AS owner,
                CASE
                    WHEN (r.tab = 'DC DERBY Go 1 Draw'::text) THEN (r.c ->> 3)
                    ELSE (r.o ->> 'Rider Name'::text)
                END AS rider,
                CASE
                    WHEN (r.tab = 'DC DERBY Go 1 Draw'::text) THEN (r.c ->> 4)
                    ELSE (r.o ->> 'Horse Name'::text)
                END AS horse,
                CASE
                    WHEN (r.tab = 'DC DERBY Go 1 Draw'::text) THEN (r.c ->> 8)
                    ELSE (r.o ->> 'Sire Name'::text)
                END AS sire,
                CASE
                    WHEN (r.tab = 'DC DERBY Go 1 Draw'::text) THEN (r.c ->> 9)
                    ELSE COALESCE((r.o ->> 'Slot Holder'::text), (r.o ->> 'Slot Holder '::text))
                END AS slot_holder,
                CASE
                    WHEN (r.tab = 'DC DERBY Go 1 Draw'::text) THEN (r.c ->> 5)
                    ELSE COALESCE((r.o ->> 'Place'::text), (r.o ->> 'Placement'::text))
                END AS place,
                CASE
                    WHEN (r.tab = 'DC DERBY Go 1 Draw'::text) THEN (r.c ->> 6)
                    ELSE COALESCE((r.o ->> 'Run Time'::text), (r.o ->> 'Average'::text))
                END AS time_raw,
                CASE
                    WHEN (r.tab = 'DC DERBY Go 1 Draw'::text) THEN (r.c ->> 7)
                    ELSE COALESCE((r.o ->> 'Money Won'::text), (r.o ->> 'Money won'::text))
                END AS money_raw,
                CASE
                    WHEN (r.tab = 'DC DERBY Go 1 Draw'::text) THEN (r.c ->> 10)
                    ELSE COALESCE((r.o ->> 'DC Slot Pay'::text), (r.o ->> 'DC SLOT Money'::text), (r.o ->> 'Slot Holder money'::text))
                END AS slot_pay_raw
           FROM r
        )
 SELECT 'Diamond Classic 2025 Main Event (Abilene TX)'::text AS event_name,
    class_name,
    round,
    owner,
    rider,
    horse,
    sire,
    slot_holder,
    NULLIF(TRIM(BOTH FROM place), ''::text) AS place,
    time_raw,
        CASE
            WHEN (time_raw ~ '^\$?[0-9]+(\.[0-9]+)?$'::text) THEN (replace(time_raw, '$'::text, ''::text))::numeric
            ELSE NULL::numeric
        END AS time_sec,
        CASE
            WHEN (replace(replace(money_raw, '$'::text, ''::text), ','::text, ''::text) ~ '^[0-9]+(\.[0-9]+)?$'::text) THEN round((replace(replace(money_raw, '$'::text, ''::text), ','::text, ''::text))::numeric, 2)
            ELSE NULL::numeric
        END AS money_won,
        CASE
            WHEN (replace(replace(slot_pay_raw, '$'::text, ''::text), ','::text, ''::text) ~ '^[0-9]+(\.[0-9]+)?$'::text) THEN round((replace(replace(slot_pay_raw, '$'::text, ''::text), ','::text, ''::text))::numeric, 2)
            ELSE NULL::numeric
        END AS slot_pay,
    sheet_id,
    tab,
    row_no
   FROM t
  WHERE (COALESCE(NULLIF(TRIM(BOTH FROM horse), ''::text), ''::text) !~* '^(scratch|hole|horse name)?$'::text);


--
-- Name: dc2025_runs_dedup; Type: VIEW; Schema: barrel_db; Owner: -
--

CREATE VIEW barrel_db.dc2025_runs_dedup AS
 WITH pick AS (
         SELECT x.tab,
            x.sheet_id
           FROM ( SELECT d.tab,
                    d.sheet_id,
                    row_number() OVER (PARTITION BY d.tab ORDER BY
                        CASE
                            WHEN ((d.tab ~* 'derby'::text) AND (d.sheet_id ~~ '1isr%'::text)) THEN 0
                            WHEN ((d.tab ~* 'futurity'::text) AND (d.sheet_id ~~ '1Ab0%'::text)) THEN 0
                            WHEN ((d.tab ~* '^dcopen'::text) AND (d.sheet_id ~~ '18_b%'::text)) THEN 0
                            ELSE 1
                        END, d.sheet_id) AS rn
                   FROM ( SELECT DISTINCT dc2025_sheet_rows.tab,
                            dc2025_sheet_rows.sheet_id
                           FROM barrel_db.dc2025_sheet_rows) d) x
          WHERE (x.rn = 1)
        )
 SELECT a.sheet_id,
    a.tab,
    a.discipline,
    a.race,
    a.row_no,
    a.owner,
    a.rider,
    a.horse,
    a.sire,
    a.place,
    a.time_raw,
    a.money_won
   FROM (barrel_db.dc2025_all_runs a
     JOIN pick p USING (tab, sheet_id));


--
-- Name: VIEW dc2025_runs_dedup; Type: COMMENT; Schema: barrel_db; Owner: -
--

COMMENT ON VIEW barrel_db.dc2025_runs_dedup IS 'One copy per tab (official Derby sheet for Derby tabs, official Futurity sheet for Futurity tabs, Section 2 sheet for DC Open). Undo: drop view barrel_db.dc2025_runs_dedup;';


--
-- Name: ebr_combined_cols; Type: TABLE; Schema: barrel_db; Owner: -
--

CREATE TABLE barrel_db.ebr_combined_cols (
    table_id text,
    c_date integer,
    c_arena integer,
    c_event integer,
    c_div integer,
    c_pl integer,
    c_rider integer,
    c_horse integer,
    c_time integer,
    c_pay integer,
    c_org integer
);
ALTER TABLE ONLY barrel_db.ebr_combined_cols ALTER COLUMN table_id SET (pg_attver=73838857576);
ALTER TABLE ONLY barrel_db.ebr_combined_cols ALTER COLUMN c_date SET (pg_attver=73838857576);
ALTER TABLE ONLY barrel_db.ebr_combined_cols ALTER COLUMN c_arena SET (pg_attver=73838857576);
ALTER TABLE ONLY barrel_db.ebr_combined_cols ALTER COLUMN c_event SET (pg_attver=73838857576);
ALTER TABLE ONLY barrel_db.ebr_combined_cols ALTER COLUMN c_div SET (pg_attver=73838857576);
ALTER TABLE ONLY barrel_db.ebr_combined_cols ALTER COLUMN c_pl SET (pg_attver=73838857576);
ALTER TABLE ONLY barrel_db.ebr_combined_cols ALTER COLUMN c_rider SET (pg_attver=73838857576);
ALTER TABLE ONLY barrel_db.ebr_combined_cols ALTER COLUMN c_horse SET (pg_attver=73838857576);
ALTER TABLE ONLY barrel_db.ebr_combined_cols ALTER COLUMN c_time SET (pg_attver=73838857576);
ALTER TABLE ONLY barrel_db.ebr_combined_cols ALTER COLUMN c_pay SET (pg_attver=73838857576);
ALTER TABLE ONLY barrel_db.ebr_combined_cols ALTER COLUMN c_org SET (pg_attver=73838857576);


--
-- Name: ebr_combined_results; Type: TABLE; Schema: barrel_db; Owner: -
--

CREATE TABLE barrel_db.ebr_combined_results (
    page text,
    table_id text,
    row_no integer,
    header text,
    cells text
);
ALTER TABLE ONLY barrel_db.ebr_combined_results ALTER COLUMN page SET (pg_attver=73702347072);
ALTER TABLE ONLY barrel_db.ebr_combined_results ALTER COLUMN table_id SET (pg_attver=73702347072);
ALTER TABLE ONLY barrel_db.ebr_combined_results ALTER COLUMN row_no SET (pg_attver=73702347072);
ALTER TABLE ONLY barrel_db.ebr_combined_results ALTER COLUMN header SET (pg_attver=73702347072);
ALTER TABLE ONLY barrel_db.ebr_combined_results ALTER COLUMN cells SET (pg_attver=73702347072);


--
-- Name: TABLE ebr_combined_results; Type: COMMENT; Schema: barrel_db; Owner: -
--

COMMENT ON TABLE barrel_db.ebr_combined_results IS 'eBarrelRacing yearly combined results tables (2014, 2016-2024), full pull 2026-12-16 via the site data feed (Kinnon OK). Cells pipe-joined in header order (wdt_ID|Date|Arena|Event|D|PL|Rider|Horse|Time|Pay|producer code). Overlaps ebr per-event rows already in barrel_db.results: do not add money across both.';


--
-- Name: ebr_combined_typed; Type: VIEW; Schema: barrel_db; Owner: -
--

CREATE VIEW barrel_db.ebr_combined_typed AS
 SELECT r.table_id,
    r.row_no,
    z.c[p.c_date] AS event_date_raw,
    z.c[p.c_arena] AS arena,
    z.c[p.c_event] AS class,
    z.c[p.c_div] AS division,
    z.c[p.c_pl] AS place,
    NULLIF(z.c[p.c_rider], ''::text) AS rider,
    NULLIF(NULLIF(z.c[p.c_horse], ''::text), 'N/A'::text) AS horse,
        CASE
            WHEN (z.c[p.c_time] ~ '^\d+(\.\d+)?$'::text) THEN (z.c[p.c_time])::numeric
            ELSE NULL::numeric
        END AS time_sec,
        CASE
            WHEN (replace(z.c[p.c_pay], ','::text, ''::text) ~ '^\d+(\.\d+)?$'::text) THEN (replace(z.c[p.c_pay], ','::text, ''::text))::numeric
            ELSE NULL::numeric
        END AS pay_usd,
    z.c[p.c_org] AS producer_code
   FROM ((barrel_db.ebr_combined_results r
     JOIN barrel_db.ebr_combined_cols p USING (table_id))
     CROSS JOIN LATERAL ( SELECT string_to_array(r.cells, '|'::text) AS c) z);


--
-- Name: VIEW ebr_combined_typed; Type: COMMENT; Schema: barrel_db; Owner: -
--

COMMENT ON VIEW barrel_db.ebr_combined_typed IS 'Typed eBarrelRacing yearly combined tables. Undo: drop view barrel_db.ebr_combined_typed; drop table barrel_db.ebr_combined_cols;';


--
-- Name: ebr_csv_results; Type: TABLE; Schema: barrel_db; Owner: -
--

CREATE TABLE barrel_db.ebr_csv_results (
    url text,
    file_url text,
    row_no integer,
    cells text
);
ALTER TABLE ONLY barrel_db.ebr_csv_results ALTER COLUMN url SET (pg_attver=73455747280);
ALTER TABLE ONLY barrel_db.ebr_csv_results ALTER COLUMN file_url SET (pg_attver=73455747280);
ALTER TABLE ONLY barrel_db.ebr_csv_results ALTER COLUMN row_no SET (pg_attver=73455747280);
ALTER TABLE ONLY barrel_db.ebr_csv_results ALTER COLUMN cells SET (pg_attver=73455747280);


--
-- Name: TABLE ebr_csv_results; Type: COMMENT; Schema: barrel_db; Owner: -
--

COMMENT ON TABLE barrel_db.ebr_csv_results IS 'eBarrelRacing results posts whose table points at an uploaded CSV file; the CSV pulled directly. Raw cells pipe-joined.';


--
-- Name: ebr_gs_results; Type: TABLE; Schema: barrel_db; Owner: -
--

CREATE TABLE barrel_db.ebr_gs_results (
    url text,
    sheet_url text,
    tab text,
    gid text,
    row_no integer,
    cells text
);
ALTER TABLE ONLY barrel_db.ebr_gs_results ALTER COLUMN url SET (pg_attver=73451314160);
ALTER TABLE ONLY barrel_db.ebr_gs_results ALTER COLUMN sheet_url SET (pg_attver=73451314160);
ALTER TABLE ONLY barrel_db.ebr_gs_results ALTER COLUMN tab SET (pg_attver=73451314160);
ALTER TABLE ONLY barrel_db.ebr_gs_results ALTER COLUMN gid SET (pg_attver=73451314160);
ALTER TABLE ONLY barrel_db.ebr_gs_results ALTER COLUMN row_no SET (pg_attver=73451314160);
ALTER TABLE ONLY barrel_db.ebr_gs_results ALTER COLUMN cells SET (pg_attver=73451314160);


--
-- Name: TABLE ebr_gs_results; Type: COMMENT; Schema: barrel_db; Owner: -
--

COMMENT ON TABLE barrel_db.ebr_gs_results IS 'eBarrelRacing results posts that embed a published Google Sheet; every tab pulled as CSV. Raw cells pipe-joined.';


--
-- Name: ebr_missing_results; Type: TABLE; Schema: barrel_db; Owner: -
--

CREATE TABLE barrel_db.ebr_missing_results (
    post_id text,
    post_date text,
    post_title text,
    url text,
    table_no integer,
    header text,
    cells text,
    loaded_at timestamp with time zone DEFAULT now()
);
ALTER TABLE ONLY barrel_db.ebr_missing_results ALTER COLUMN post_id SET (pg_attver=73079159928);
ALTER TABLE ONLY barrel_db.ebr_missing_results ALTER COLUMN post_date SET (pg_attver=73079159928);
ALTER TABLE ONLY barrel_db.ebr_missing_results ALTER COLUMN post_title SET (pg_attver=73079159928);
ALTER TABLE ONLY barrel_db.ebr_missing_results ALTER COLUMN url SET (pg_attver=73079159928);
ALTER TABLE ONLY barrel_db.ebr_missing_results ALTER COLUMN table_no SET (pg_attver=73079159928);
ALTER TABLE ONLY barrel_db.ebr_missing_results ALTER COLUMN header SET (pg_attver=73079159928);
ALTER TABLE ONLY barrel_db.ebr_missing_results ALTER COLUMN cells SET (pg_attver=73079159928);
ALTER TABLE ONLY barrel_db.ebr_missing_results ALTER COLUMN loaded_at SET (pg_attver=73079159928);


--
-- Name: horse_incentive_links; Type: TABLE; Schema: barrel_db; Owner: -
--

CREATE TABLE barrel_db.horse_incentive_links (
    horse_key text,
    program text,
    kind text,
    n bigint,
    y0 text,
    y1 text
);
ALTER TABLE ONLY barrel_db.horse_incentive_links ALTER COLUMN horse_key SET (pg_attver=67298734368);
ALTER TABLE ONLY barrel_db.horse_incentive_links ALTER COLUMN program SET (pg_attver=67298734368);
ALTER TABLE ONLY barrel_db.horse_incentive_links ALTER COLUMN kind SET (pg_attver=67298734368);
ALTER TABLE ONLY barrel_db.horse_incentive_links ALTER COLUMN n SET (pg_attver=67298734368);
ALTER TABLE ONLY barrel_db.horse_incentive_links ALTER COLUMN y0 SET (pg_attver=67298734368);
ALTER TABLE ONLY barrel_db.horse_incentive_links ALTER COLUMN y1 SET (pg_attver=67298734368);


--
-- Name: horses; Type: TABLE; Schema: barrel_db; Owner: -
--

CREATE TABLE barrel_db.horses (
    horse_key text,
    horse_name text,
    sire text,
    dam text,
    dam_sire text,
    reg_no text,
    results bigint,
    sources bigint,
    usd_won numeric,
    riders bigint,
    first_date text,
    last_date text,
    allbreed_horse_id text,
    breed text,
    sex text,
    dob text
);
ALTER TABLE ONLY barrel_db.horses ALTER COLUMN horse_key SET (pg_attver=66907581024);
ALTER TABLE ONLY barrel_db.horses ALTER COLUMN horse_name SET (pg_attver=66907581024);
ALTER TABLE ONLY barrel_db.horses ALTER COLUMN sire SET (pg_attver=66907581024);
ALTER TABLE ONLY barrel_db.horses ALTER COLUMN dam SET (pg_attver=66907581024);
ALTER TABLE ONLY barrel_db.horses ALTER COLUMN dam_sire SET (pg_attver=66907581024);
ALTER TABLE ONLY barrel_db.horses ALTER COLUMN reg_no SET (pg_attver=66907581024);
ALTER TABLE ONLY barrel_db.horses ALTER COLUMN results SET (pg_attver=66907581024);
ALTER TABLE ONLY barrel_db.horses ALTER COLUMN sources SET (pg_attver=66907581024);
ALTER TABLE ONLY barrel_db.horses ALTER COLUMN usd_won SET (pg_attver=66907581024);
ALTER TABLE ONLY barrel_db.horses ALTER COLUMN riders SET (pg_attver=66907581024);
ALTER TABLE ONLY barrel_db.horses ALTER COLUMN first_date SET (pg_attver=66907581024);
ALTER TABLE ONLY barrel_db.horses ALTER COLUMN last_date SET (pg_attver=66907581024);
ALTER TABLE ONLY barrel_db.horses ALTER COLUMN allbreed_horse_id SET (pg_attver=66930597520);
ALTER TABLE ONLY barrel_db.horses ALTER COLUMN breed SET (pg_attver=66930598296);
ALTER TABLE ONLY barrel_db.horses ALTER COLUMN sex SET (pg_attver=66930599040);
ALTER TABLE ONLY barrel_db.horses ALTER COLUMN dob SET (pg_attver=66930599776);


--
-- Name: incentive_events; Type: TABLE; Schema: barrel_db; Owner: -
--

CREATE TABLE barrel_db.incentive_events (
    program_slug text,
    program text,
    year text,
    event text,
    start_date text,
    end_date text,
    location text,
    notes text,
    source_url text
);
ALTER TABLE ONLY barrel_db.incentive_events ALTER COLUMN program_slug SET (pg_attver=66957873832);
ALTER TABLE ONLY barrel_db.incentive_events ALTER COLUMN program SET (pg_attver=66957873832);
ALTER TABLE ONLY barrel_db.incentive_events ALTER COLUMN year SET (pg_attver=66957873832);
ALTER TABLE ONLY barrel_db.incentive_events ALTER COLUMN event SET (pg_attver=66957873832);
ALTER TABLE ONLY barrel_db.incentive_events ALTER COLUMN start_date SET (pg_attver=66957873832);
ALTER TABLE ONLY barrel_db.incentive_events ALTER COLUMN end_date SET (pg_attver=66957873832);
ALTER TABLE ONLY barrel_db.incentive_events ALTER COLUMN location SET (pg_attver=66957873832);
ALTER TABLE ONLY barrel_db.incentive_events ALTER COLUMN notes SET (pg_attver=66957873832);
ALTER TABLE ONLY barrel_db.incentive_events ALTER COLUMN source_url SET (pg_attver=66957873832);


--
-- Name: incentive_foal_people; Type: TABLE; Schema: barrel_db; Owner: -
--

CREATE TABLE barrel_db.incentive_foal_people (
    program_slug text,
    foal_slug text,
    horse_name text,
    sire text,
    dam text,
    damsire text,
    age text,
    breeder_nominator text,
    owner text,
    source_url text
);
ALTER TABLE ONLY barrel_db.incentive_foal_people ALTER COLUMN program_slug SET (pg_attver=67001755936);
ALTER TABLE ONLY barrel_db.incentive_foal_people ALTER COLUMN foal_slug SET (pg_attver=67001755936);
ALTER TABLE ONLY barrel_db.incentive_foal_people ALTER COLUMN horse_name SET (pg_attver=67001755936);
ALTER TABLE ONLY barrel_db.incentive_foal_people ALTER COLUMN sire SET (pg_attver=67001755936);
ALTER TABLE ONLY barrel_db.incentive_foal_people ALTER COLUMN dam SET (pg_attver=67001755936);
ALTER TABLE ONLY barrel_db.incentive_foal_people ALTER COLUMN damsire SET (pg_attver=67001755936);
ALTER TABLE ONLY barrel_db.incentive_foal_people ALTER COLUMN age SET (pg_attver=67001755936);
ALTER TABLE ONLY barrel_db.incentive_foal_people ALTER COLUMN breeder_nominator SET (pg_attver=67001755936);
ALTER TABLE ONLY barrel_db.incentive_foal_people ALTER COLUMN owner SET (pg_attver=67001755936);
ALTER TABLE ONLY barrel_db.incentive_foal_people ALTER COLUMN source_url SET (pg_attver=67001755936);


--
-- Name: incentive_foals; Type: TABLE; Schema: barrel_db; Owner: -
--

CREATE TABLE barrel_db.incentive_foals (
    program_slug text,
    program text,
    year text,
    horse text,
    sire text,
    dam text,
    owner text,
    notes text,
    source_url text,
    horse_dob text,
    nominator text,
    breeder text,
    horse_name text,
    horse_norm text,
    registration text,
    sex text
);
ALTER TABLE ONLY barrel_db.incentive_foals ALTER COLUMN program_slug SET (pg_attver=66958707792);
ALTER TABLE ONLY barrel_db.incentive_foals ALTER COLUMN program SET (pg_attver=66958707792);
ALTER TABLE ONLY barrel_db.incentive_foals ALTER COLUMN year SET (pg_attver=66958707792);
ALTER TABLE ONLY barrel_db.incentive_foals ALTER COLUMN horse SET (pg_attver=66958707792);
ALTER TABLE ONLY barrel_db.incentive_foals ALTER COLUMN sire SET (pg_attver=66958707792);
ALTER TABLE ONLY barrel_db.incentive_foals ALTER COLUMN dam SET (pg_attver=66958707792);
ALTER TABLE ONLY barrel_db.incentive_foals ALTER COLUMN owner SET (pg_attver=66958707792);
ALTER TABLE ONLY barrel_db.incentive_foals ALTER COLUMN notes SET (pg_attver=66958707792);
ALTER TABLE ONLY barrel_db.incentive_foals ALTER COLUMN source_url SET (pg_attver=66958707792);
ALTER TABLE ONLY barrel_db.incentive_foals ALTER COLUMN horse_dob SET (pg_attver=66958707792);
ALTER TABLE ONLY barrel_db.incentive_foals ALTER COLUMN nominator SET (pg_attver=66958707792);
ALTER TABLE ONLY barrel_db.incentive_foals ALTER COLUMN breeder SET (pg_attver=66958707792);
ALTER TABLE ONLY barrel_db.incentive_foals ALTER COLUMN horse_name SET (pg_attver=66958707792);
ALTER TABLE ONLY barrel_db.incentive_foals ALTER COLUMN horse_norm SET (pg_attver=66958707792);
ALTER TABLE ONLY barrel_db.incentive_foals ALTER COLUMN registration SET (pg_attver=66958707792);
ALTER TABLE ONLY barrel_db.incentive_foals ALTER COLUMN sex SET (pg_attver=66958707792);


--
-- Name: incentive_nominators; Type: TABLE; Schema: barrel_db; Owner: -
--

CREATE TABLE barrel_db.incentive_nominators (
    program_slug text,
    program text,
    person_or_business_name text,
    role text,
    linked_horse text,
    email text,
    phone text,
    address text,
    city text,
    state text,
    country text,
    source_url text,
    scraped_at text
);
ALTER TABLE ONLY barrel_db.incentive_nominators ALTER COLUMN program_slug SET (pg_attver=67014631568);
ALTER TABLE ONLY barrel_db.incentive_nominators ALTER COLUMN program SET (pg_attver=67014631568);
ALTER TABLE ONLY barrel_db.incentive_nominators ALTER COLUMN person_or_business_name SET (pg_attver=67014631568);
ALTER TABLE ONLY barrel_db.incentive_nominators ALTER COLUMN role SET (pg_attver=67014631568);
ALTER TABLE ONLY barrel_db.incentive_nominators ALTER COLUMN linked_horse SET (pg_attver=67014631568);
ALTER TABLE ONLY barrel_db.incentive_nominators ALTER COLUMN email SET (pg_attver=67014631568);
ALTER TABLE ONLY barrel_db.incentive_nominators ALTER COLUMN phone SET (pg_attver=67014631568);
ALTER TABLE ONLY barrel_db.incentive_nominators ALTER COLUMN address SET (pg_attver=67014631568);
ALTER TABLE ONLY barrel_db.incentive_nominators ALTER COLUMN city SET (pg_attver=67014631568);
ALTER TABLE ONLY barrel_db.incentive_nominators ALTER COLUMN state SET (pg_attver=67014631568);
ALTER TABLE ONLY barrel_db.incentive_nominators ALTER COLUMN country SET (pg_attver=67014631568);
ALTER TABLE ONLY barrel_db.incentive_nominators ALTER COLUMN source_url SET (pg_attver=67014631568);
ALTER TABLE ONLY barrel_db.incentive_nominators ALTER COLUMN scraped_at SET (pg_attver=67014631568);


--
-- Name: incentive_payouts; Type: TABLE; Schema: barrel_db; Owner: -
--

CREATE TABLE barrel_db.incentive_payouts (
    program_slug text,
    program text,
    year text,
    event text,
    class_or_division text,
    place text,
    horse text,
    rider text,
    sire text,
    dam text,
    owner text,
    time_or_score text,
    payout_usd text,
    notes text,
    source_url text
);
ALTER TABLE ONLY barrel_db.incentive_payouts ALTER COLUMN program_slug SET (pg_attver=67017980576);
ALTER TABLE ONLY barrel_db.incentive_payouts ALTER COLUMN program SET (pg_attver=67017980576);
ALTER TABLE ONLY barrel_db.incentive_payouts ALTER COLUMN year SET (pg_attver=67017980576);
ALTER TABLE ONLY barrel_db.incentive_payouts ALTER COLUMN event SET (pg_attver=67017980576);
ALTER TABLE ONLY barrel_db.incentive_payouts ALTER COLUMN class_or_division SET (pg_attver=67017980576);
ALTER TABLE ONLY barrel_db.incentive_payouts ALTER COLUMN place SET (pg_attver=67017980576);
ALTER TABLE ONLY barrel_db.incentive_payouts ALTER COLUMN horse SET (pg_attver=67017980576);
ALTER TABLE ONLY barrel_db.incentive_payouts ALTER COLUMN rider SET (pg_attver=67017980576);
ALTER TABLE ONLY barrel_db.incentive_payouts ALTER COLUMN sire SET (pg_attver=67017980576);
ALTER TABLE ONLY barrel_db.incentive_payouts ALTER COLUMN dam SET (pg_attver=67017980576);
ALTER TABLE ONLY barrel_db.incentive_payouts ALTER COLUMN owner SET (pg_attver=67017980576);
ALTER TABLE ONLY barrel_db.incentive_payouts ALTER COLUMN time_or_score SET (pg_attver=67017980576);
ALTER TABLE ONLY barrel_db.incentive_payouts ALTER COLUMN payout_usd SET (pg_attver=67017980576);
ALTER TABLE ONLY barrel_db.incentive_payouts ALTER COLUMN notes SET (pg_attver=67017980576);
ALTER TABLE ONLY barrel_db.incentive_payouts ALTER COLUMN source_url SET (pg_attver=67017980576);


--
-- Name: incentive_payouts_clean; Type: VIEW; Schema: barrel_db; Owner: -
--

CREATE VIEW barrel_db.incentive_payouts_clean AS
 SELECT program_slug,
    program,
    year,
    event,
    class_or_division,
    place,
    horse,
    rider,
    sire,
    dam,
    owner,
    time_or_score,
    payout_usd,
    notes,
    source_url,
        CASE
            WHEN (replace(payout_usd, ','::text, ''::text) ~ '^[0-9]+(\.[0-9]+)?$'::text) THEN (replace(payout_usd, ','::text, ''::text))::numeric
            ELSE NULL::numeric
        END AS payout_num
   FROM barrel_db.incentive_payouts
  WHERE ((COALESCE(NULLIF(horse, ''::text), NULLIF(rider, ''::text)) IS NOT NULL) AND (COALESCE(notes, ''::text) !~* 'table type: (standings/stats|payoff summary)'::text) AND (COALESCE(notes, ''::text) !~ '\mTOTAL\M'::text));


--
-- Name: incentive_rules_fees; Type: TABLE; Schema: barrel_db; Owner: -
--

CREATE TABLE barrel_db.incentive_rules_fees (
    program_slug text,
    program text,
    year text,
    item text,
    amount text,
    due_date text,
    detail text,
    source_url text
);
ALTER TABLE ONLY barrel_db.incentive_rules_fees ALTER COLUMN program_slug SET (pg_attver=67202904600);
ALTER TABLE ONLY barrel_db.incentive_rules_fees ALTER COLUMN program SET (pg_attver=67202904600);
ALTER TABLE ONLY barrel_db.incentive_rules_fees ALTER COLUMN year SET (pg_attver=67202904600);
ALTER TABLE ONLY barrel_db.incentive_rules_fees ALTER COLUMN item SET (pg_attver=67202904600);
ALTER TABLE ONLY barrel_db.incentive_rules_fees ALTER COLUMN amount SET (pg_attver=67202904600);
ALTER TABLE ONLY barrel_db.incentive_rules_fees ALTER COLUMN due_date SET (pg_attver=67202904600);
ALTER TABLE ONLY barrel_db.incentive_rules_fees ALTER COLUMN detail SET (pg_attver=67202904600);
ALTER TABLE ONLY barrel_db.incentive_rules_fees ALTER COLUMN source_url SET (pg_attver=67202904600);


--
-- Name: incentive_stallion_enrollments; Type: TABLE; Schema: barrel_db; Owner: -
--

CREATE TABLE barrel_db.incentive_stallion_enrollments (
    program_slug text,
    program text,
    year text,
    stallion text,
    owner_or_nominator text,
    status text,
    notes text,
    source_url text
);
ALTER TABLE ONLY barrel_db.incentive_stallion_enrollments ALTER COLUMN program_slug SET (pg_attver=67203691224);
ALTER TABLE ONLY barrel_db.incentive_stallion_enrollments ALTER COLUMN program SET (pg_attver=67203691224);
ALTER TABLE ONLY barrel_db.incentive_stallion_enrollments ALTER COLUMN year SET (pg_attver=67203691224);
ALTER TABLE ONLY barrel_db.incentive_stallion_enrollments ALTER COLUMN stallion SET (pg_attver=67203691224);
ALTER TABLE ONLY barrel_db.incentive_stallion_enrollments ALTER COLUMN owner_or_nominator SET (pg_attver=67203691224);
ALTER TABLE ONLY barrel_db.incentive_stallion_enrollments ALTER COLUMN status SET (pg_attver=67203691224);
ALTER TABLE ONLY barrel_db.incentive_stallion_enrollments ALTER COLUMN notes SET (pg_attver=67203691224);
ALTER TABLE ONLY barrel_db.incentive_stallion_enrollments ALTER COLUMN source_url SET (pg_attver=67203691224);


--
-- Name: nbha_show_results; Type: TABLE; Schema: barrel_db; Owner: -
--

CREATE TABLE barrel_db.nbha_show_results (
    file text,
    section text,
    division text,
    place integer,
    time_sec numeric,
    rider text,
    horse text,
    payout_usd numeric,
    format text,
    source_url text
);
ALTER TABLE ONLY barrel_db.nbha_show_results ALTER COLUMN file SET (pg_attver=73433898576);
ALTER TABLE ONLY barrel_db.nbha_show_results ALTER COLUMN section SET (pg_attver=73433898576);
ALTER TABLE ONLY barrel_db.nbha_show_results ALTER COLUMN division SET (pg_attver=73433898576);
ALTER TABLE ONLY barrel_db.nbha_show_results ALTER COLUMN place SET (pg_attver=73433898576);
ALTER TABLE ONLY barrel_db.nbha_show_results ALTER COLUMN time_sec SET (pg_attver=73433898576);
ALTER TABLE ONLY barrel_db.nbha_show_results ALTER COLUMN rider SET (pg_attver=73433898576);
ALTER TABLE ONLY barrel_db.nbha_show_results ALTER COLUMN horse SET (pg_attver=73433898576);
ALTER TABLE ONLY barrel_db.nbha_show_results ALTER COLUMN payout_usd SET (pg_attver=73433898576);
ALTER TABLE ONLY barrel_db.nbha_show_results ALTER COLUMN format SET (pg_attver=73433898576);
ALTER TABLE ONLY barrel_db.nbha_show_results ALTER COLUMN source_url SET (pg_attver=73433898576);


--
-- Name: TABLE nbha_show_results; Type: COMMENT; Schema: barrel_db; Owner: -
--

COMMENT ON TABLE barrel_db.nbha_show_results IS 'NBHA major show results PDFs 2017-2020 from nbha.com media library. Hometown column dropped. 777/888/999 times = no time/penalty codes. source_url is the file name only (real path has year/month folder).';


--
-- Name: produce_records; Type: TABLE; Schema: barrel_db; Owner: -
--

CREATE TABLE barrel_db.produce_records (
    source_id text,
    hip text,
    mare text,
    produce_year text,
    produce_name text,
    produce_sex text,
    produce_sire text,
    produce_notes text,
    in_foal_to text,
    last_service_date text,
    breeding_status text,
    horse text,
    consignor text,
    sale_name text,
    sale_date text,
    confidence text,
    source_url text,
    source_platform text,
    source_kind text,
    scraped_at text
);
ALTER TABLE ONLY barrel_db.produce_records ALTER COLUMN source_id SET (pg_attver=67215377488);
ALTER TABLE ONLY barrel_db.produce_records ALTER COLUMN hip SET (pg_attver=67215377488);
ALTER TABLE ONLY barrel_db.produce_records ALTER COLUMN mare SET (pg_attver=67215377488);
ALTER TABLE ONLY barrel_db.produce_records ALTER COLUMN produce_year SET (pg_attver=67215377488);
ALTER TABLE ONLY barrel_db.produce_records ALTER COLUMN produce_name SET (pg_attver=67215377488);
ALTER TABLE ONLY barrel_db.produce_records ALTER COLUMN produce_sex SET (pg_attver=67215377488);
ALTER TABLE ONLY barrel_db.produce_records ALTER COLUMN produce_sire SET (pg_attver=67215377488);
ALTER TABLE ONLY barrel_db.produce_records ALTER COLUMN produce_notes SET (pg_attver=67215377488);
ALTER TABLE ONLY barrel_db.produce_records ALTER COLUMN in_foal_to SET (pg_attver=67215377488);
ALTER TABLE ONLY barrel_db.produce_records ALTER COLUMN last_service_date SET (pg_attver=67215377488);
ALTER TABLE ONLY barrel_db.produce_records ALTER COLUMN breeding_status SET (pg_attver=67215377488);
ALTER TABLE ONLY barrel_db.produce_records ALTER COLUMN horse SET (pg_attver=67215377488);
ALTER TABLE ONLY barrel_db.produce_records ALTER COLUMN consignor SET (pg_attver=67215377488);
ALTER TABLE ONLY barrel_db.produce_records ALTER COLUMN sale_name SET (pg_attver=67215377488);
ALTER TABLE ONLY barrel_db.produce_records ALTER COLUMN sale_date SET (pg_attver=67215377488);
ALTER TABLE ONLY barrel_db.produce_records ALTER COLUMN confidence SET (pg_attver=67215377488);
ALTER TABLE ONLY barrel_db.produce_records ALTER COLUMN source_url SET (pg_attver=67215377488);
ALTER TABLE ONLY barrel_db.produce_records ALTER COLUMN source_platform SET (pg_attver=67215377488);
ALTER TABLE ONLY barrel_db.produce_records ALTER COLUMN source_kind SET (pg_attver=67215377488);
ALTER TABLE ONLY barrel_db.produce_records ALTER COLUMN scraped_at SET (pg_attver=67215377488);


--
-- Name: public_event_results; Type: TABLE; Schema: barrel_db; Owner: -
--

CREATE TABLE barrel_db.public_event_results (
    source text,
    source_url text,
    event_year integer,
    file text,
    event text,
    section text,
    division text,
    place text,
    back_no text,
    rider text,
    city text,
    state text,
    horse text,
    owner text,
    "time" text,
    payout text
);
ALTER TABLE ONLY barrel_db.public_event_results ALTER COLUMN source SET (pg_attver=67326990944);
ALTER TABLE ONLY barrel_db.public_event_results ALTER COLUMN source_url SET (pg_attver=67326990944);
ALTER TABLE ONLY barrel_db.public_event_results ALTER COLUMN event_year SET (pg_attver=67326990944);
ALTER TABLE ONLY barrel_db.public_event_results ALTER COLUMN file SET (pg_attver=67326990944);
ALTER TABLE ONLY barrel_db.public_event_results ALTER COLUMN event SET (pg_attver=67326990944);
ALTER TABLE ONLY barrel_db.public_event_results ALTER COLUMN section SET (pg_attver=67326990944);
ALTER TABLE ONLY barrel_db.public_event_results ALTER COLUMN division SET (pg_attver=67326990944);
ALTER TABLE ONLY barrel_db.public_event_results ALTER COLUMN place SET (pg_attver=67326990944);
ALTER TABLE ONLY barrel_db.public_event_results ALTER COLUMN back_no SET (pg_attver=67326990944);
ALTER TABLE ONLY barrel_db.public_event_results ALTER COLUMN rider SET (pg_attver=67326990944);
ALTER TABLE ONLY barrel_db.public_event_results ALTER COLUMN city SET (pg_attver=67326990944);
ALTER TABLE ONLY barrel_db.public_event_results ALTER COLUMN state SET (pg_attver=67326990944);
ALTER TABLE ONLY barrel_db.public_event_results ALTER COLUMN horse SET (pg_attver=67326990944);
ALTER TABLE ONLY barrel_db.public_event_results ALTER COLUMN owner SET (pg_attver=67326990944);
ALTER TABLE ONLY barrel_db.public_event_results ALTER COLUMN "time" SET (pg_attver=67326990944);
ALTER TABLE ONLY barrel_db.public_event_results ALTER COLUMN payout SET (pg_attver=67326990944);


--
-- Name: results; Type: TABLE; Schema: barrel_db; Owner: -
--

CREATE TABLE barrel_db.results (
    source_view text,
    source_platform text,
    source_result_id text,
    native_run_id text,
    source_event_id text,
    source_class_id text,
    event_name text,
    event_date text,
    event_end_date text,
    city text,
    state text,
    country text,
    venue text,
    class_name text,
    discipline text,
    sub_discipline text,
    event_sub text,
    sanctioning text,
    sanction_kind text,
    standing_year text,
    rider_name text,
    rider_native_id text,
    rider_member_id text,
    rider_hometown text,
    rider_key text,
    horse_name text,
    horse_reg_no text,
    horse_native_id text,
    sire text,
    dam text,
    dam_sire text,
    owner text,
    breeder text,
    horse_key text,
    place text,
    time_sec numeric,
    time_raw text,
    payout numeric,
    payout_currency text,
    class_purse text,
    draw_order text,
    run_type text,
    source_url text,
    dup_reason text,
    points numeric
);
ALTER TABLE ONLY barrel_db.results ALTER COLUMN source_view SET (pg_attver=65615711656);
ALTER TABLE ONLY barrel_db.results ALTER COLUMN source_platform SET (pg_attver=65615711656);
ALTER TABLE ONLY barrel_db.results ALTER COLUMN source_result_id SET (pg_attver=65615711656);
ALTER TABLE ONLY barrel_db.results ALTER COLUMN native_run_id SET (pg_attver=65615711656);
ALTER TABLE ONLY barrel_db.results ALTER COLUMN source_event_id SET (pg_attver=65615711656);
ALTER TABLE ONLY barrel_db.results ALTER COLUMN source_class_id SET (pg_attver=65615711656);
ALTER TABLE ONLY barrel_db.results ALTER COLUMN event_name SET (pg_attver=65615711656);
ALTER TABLE ONLY barrel_db.results ALTER COLUMN event_date SET (pg_attver=65615711656);
ALTER TABLE ONLY barrel_db.results ALTER COLUMN event_end_date SET (pg_attver=65615711656);
ALTER TABLE ONLY barrel_db.results ALTER COLUMN city SET (pg_attver=65615711656);
ALTER TABLE ONLY barrel_db.results ALTER COLUMN state SET (pg_attver=65615711656);
ALTER TABLE ONLY barrel_db.results ALTER COLUMN country SET (pg_attver=65615711656);
ALTER TABLE ONLY barrel_db.results ALTER COLUMN venue SET (pg_attver=65615711656);
ALTER TABLE ONLY barrel_db.results ALTER COLUMN class_name SET (pg_attver=65615711656);
ALTER TABLE ONLY barrel_db.results ALTER COLUMN discipline SET (pg_attver=65615711656);
ALTER TABLE ONLY barrel_db.results ALTER COLUMN sub_discipline SET (pg_attver=65615711656);
ALTER TABLE ONLY barrel_db.results ALTER COLUMN event_sub SET (pg_attver=65615711656);
ALTER TABLE ONLY barrel_db.results ALTER COLUMN sanctioning SET (pg_attver=65615711656);
ALTER TABLE ONLY barrel_db.results ALTER COLUMN sanction_kind SET (pg_attver=65615711656);
ALTER TABLE ONLY barrel_db.results ALTER COLUMN standing_year SET (pg_attver=65615711656);
ALTER TABLE ONLY barrel_db.results ALTER COLUMN rider_name SET (pg_attver=65615711656);
ALTER TABLE ONLY barrel_db.results ALTER COLUMN rider_native_id SET (pg_attver=65615711656);
ALTER TABLE ONLY barrel_db.results ALTER COLUMN rider_member_id SET (pg_attver=65615711656);
ALTER TABLE ONLY barrel_db.results ALTER COLUMN rider_hometown SET (pg_attver=65615711656);
ALTER TABLE ONLY barrel_db.results ALTER COLUMN rider_key SET (pg_attver=65615711656);
ALTER TABLE ONLY barrel_db.results ALTER COLUMN horse_name SET (pg_attver=65615711656);
ALTER TABLE ONLY barrel_db.results ALTER COLUMN horse_reg_no SET (pg_attver=65615711656);
ALTER TABLE ONLY barrel_db.results ALTER COLUMN horse_native_id SET (pg_attver=65615711656);
ALTER TABLE ONLY barrel_db.results ALTER COLUMN sire SET (pg_attver=65615711656);
ALTER TABLE ONLY barrel_db.results ALTER COLUMN dam SET (pg_attver=65615711656);
ALTER TABLE ONLY barrel_db.results ALTER COLUMN dam_sire SET (pg_attver=65615711656);
ALTER TABLE ONLY barrel_db.results ALTER COLUMN owner SET (pg_attver=65615711656);
ALTER TABLE ONLY barrel_db.results ALTER COLUMN breeder SET (pg_attver=65615711656);
ALTER TABLE ONLY barrel_db.results ALTER COLUMN horse_key SET (pg_attver=65615711656);
ALTER TABLE ONLY barrel_db.results ALTER COLUMN place SET (pg_attver=65615711656);
ALTER TABLE ONLY barrel_db.results ALTER COLUMN time_sec SET (pg_attver=65615711656);
ALTER TABLE ONLY barrel_db.results ALTER COLUMN time_raw SET (pg_attver=65615711656);
ALTER TABLE ONLY barrel_db.results ALTER COLUMN payout SET (pg_attver=65615711656);
ALTER TABLE ONLY barrel_db.results ALTER COLUMN payout_currency SET (pg_attver=65615711656);
ALTER TABLE ONLY barrel_db.results ALTER COLUMN class_purse SET (pg_attver=65615711656);
ALTER TABLE ONLY barrel_db.results ALTER COLUMN draw_order SET (pg_attver=65615711656);
ALTER TABLE ONLY barrel_db.results ALTER COLUMN run_type SET (pg_attver=65615711656);
ALTER TABLE ONLY barrel_db.results ALTER COLUMN source_url SET (pg_attver=65615711656);
ALTER TABLE ONLY barrel_db.results ALTER COLUMN dup_reason SET (pg_attver=74557948080);
ALTER TABLE ONLY barrel_db.results ALTER COLUMN points SET (pg_attver=85730103960);


--
-- Name: results_dedup; Type: VIEW; Schema: barrel_db; Owner: -
--

CREATE VIEW barrel_db.results_dedup WITH (security_invoker='true') AS
 WITH k AS (
         SELECT DISTINCT lower(results.rider_name) AS r,
            results.event_date AS d,
            results.payout AS p
           FROM barrel_db.results
          WHERE ((results.source_platform = 'wpra.com'::text) AND (results.payout > (0)::numeric))
        )
 SELECT source_view,
    source_platform,
    source_result_id,
    native_run_id,
    source_event_id,
    source_class_id,
    event_name,
    event_date,
    event_end_date,
    city,
    state,
    country,
    venue,
    class_name,
    discipline,
    sub_discipline,
    event_sub,
    sanctioning,
    sanction_kind,
    standing_year,
    rider_name,
    rider_native_id,
    rider_member_id,
    rider_hometown,
    rider_key,
    horse_name,
    horse_reg_no,
    horse_native_id,
    sire,
    dam,
    dam_sire,
    owner,
    breeder,
    horse_key,
    place,
    time_sec,
    time_raw,
    payout,
    payout_currency,
    class_purse,
    draw_order,
    run_type,
    source_url
   FROM barrel_db.results r
  WHERE (NOT ((source_platform = ANY (ARRAY['WPRA'::text, 'wpra.com_archive'::text])) AND (payout > (0)::numeric) AND (EXISTS ( SELECT 1
           FROM k
          WHERE ((k.r = lower(r.rider_name)) AND (k.d = r.event_date) AND (k.p = r.payout))))));


--
-- Name: VIEW results_dedup; Type: COMMENT; Schema: barrel_db; Owner: -
--

COMMENT ON VIEW barrel_db.results_dedup IS 'SUPERSEDED: use barrel_db.results_money (also removes cross-site copies). This view only removes WPRA copies.';


--
-- Name: results_money; Type: VIEW; Schema: barrel_db; Owner: -
--

CREATE VIEW barrel_db.results_money WITH (security_invoker='true') AS
 SELECT source_view,
    source_platform,
    source_result_id,
    native_run_id,
    source_event_id,
    source_class_id,
    event_name,
    event_date,
    event_end_date,
    city,
    state,
    country,
    venue,
    class_name,
    discipline,
    sub_discipline,
    event_sub,
    sanctioning,
    sanction_kind,
    standing_year,
    rider_name,
    rider_native_id,
    rider_member_id,
    rider_hometown,
    rider_key,
    horse_name,
    horse_reg_no,
    horse_native_id,
    sire,
    dam,
    dam_sire,
    owner,
    breeder,
    horse_key,
    place,
    time_sec,
    time_raw,
    payout,
    payout_currency,
    class_purse,
    draw_order,
    run_type,
    source_url,
    dup_reason
   FROM barrel_db.results
  WHERE (dup_reason IS NULL);


--
-- Name: VIEW results_money; Type: COMMENT; Schema: barrel_db; Owner: -
--

COMMENT ON VIEW barrel_db.results_money IS 'Money of record for barrel results: excludes WPRA copies and runs posted on 2+ sites (see results.dup_reason). Undo: drop view barrel_db.results_money; alter table barrel_db.results drop column dup_reason;';


--
-- Name: riders; Type: TABLE; Schema: barrel_db; Owner: -
--

CREATE TABLE barrel_db.riders (
    rider_key text,
    rider_name text,
    hometown text,
    results bigint,
    horses bigint,
    sources bigint,
    usd_won numeric
);
ALTER TABLE ONLY barrel_db.riders ALTER COLUMN rider_key SET (pg_attver=66934953944);
ALTER TABLE ONLY barrel_db.riders ALTER COLUMN rider_name SET (pg_attver=66934953944);
ALTER TABLE ONLY barrel_db.riders ALTER COLUMN hometown SET (pg_attver=66934953944);
ALTER TABLE ONLY barrel_db.riders ALTER COLUMN results SET (pg_attver=66934953944);
ALTER TABLE ONLY barrel_db.riders ALTER COLUMN horses SET (pg_attver=66934953944);
ALTER TABLE ONLY barrel_db.riders ALTER COLUMN sources SET (pg_attver=66934953944);
ALTER TABLE ONLY barrel_db.riders ALTER COLUMN usd_won SET (pg_attver=66934953944);


--
-- Name: runs; Type: TABLE; Schema: barrel_db; Owner: -
--

CREATE TABLE barrel_db.runs (
    season integer,
    rodeo_id text,
    event_name text,
    event_date text,
    city text,
    state text,
    go_round text,
    round_type text,
    contestant_id text,
    rider_name text,
    rider_hometown text,
    time_sec numeric,
    mark_type text,
    place text,
    payoff_grid numeric,
    paid text,
    delta_to_best numeric,
    d_split_clean numeric,
    ride_timestamp text,
    draw_order text,
    source_url text,
    source_file text
);
ALTER TABLE ONLY barrel_db.runs ALTER COLUMN season SET (pg_attver=65565387592);
ALTER TABLE ONLY barrel_db.runs ALTER COLUMN rodeo_id SET (pg_attver=65565387592);
ALTER TABLE ONLY barrel_db.runs ALTER COLUMN event_name SET (pg_attver=65565387592);
ALTER TABLE ONLY barrel_db.runs ALTER COLUMN event_date SET (pg_attver=65565387592);
ALTER TABLE ONLY barrel_db.runs ALTER COLUMN city SET (pg_attver=65565387592);
ALTER TABLE ONLY barrel_db.runs ALTER COLUMN state SET (pg_attver=65565387592);
ALTER TABLE ONLY barrel_db.runs ALTER COLUMN go_round SET (pg_attver=65565387592);
ALTER TABLE ONLY barrel_db.runs ALTER COLUMN round_type SET (pg_attver=65565387592);
ALTER TABLE ONLY barrel_db.runs ALTER COLUMN contestant_id SET (pg_attver=65565387592);
ALTER TABLE ONLY barrel_db.runs ALTER COLUMN rider_name SET (pg_attver=65565387592);
ALTER TABLE ONLY barrel_db.runs ALTER COLUMN rider_hometown SET (pg_attver=65565387592);
ALTER TABLE ONLY barrel_db.runs ALTER COLUMN time_sec SET (pg_attver=65565387592);
ALTER TABLE ONLY barrel_db.runs ALTER COLUMN mark_type SET (pg_attver=65565387592);
ALTER TABLE ONLY barrel_db.runs ALTER COLUMN place SET (pg_attver=65565387592);
ALTER TABLE ONLY barrel_db.runs ALTER COLUMN payoff_grid SET (pg_attver=65565387592);
ALTER TABLE ONLY barrel_db.runs ALTER COLUMN paid SET (pg_attver=65565387592);
ALTER TABLE ONLY barrel_db.runs ALTER COLUMN delta_to_best SET (pg_attver=65565387592);
ALTER TABLE ONLY barrel_db.runs ALTER COLUMN d_split_clean SET (pg_attver=65565387592);
ALTER TABLE ONLY barrel_db.runs ALTER COLUMN ride_timestamp SET (pg_attver=65565387592);
ALTER TABLE ONLY barrel_db.runs ALTER COLUMN draw_order SET (pg_attver=65565387592);
ALTER TABLE ONLY barrel_db.runs ALTER COLUMN source_url SET (pg_attver=65565387592);
ALTER TABLE ONLY barrel_db.runs ALTER COLUMN source_file SET (pg_attver=65565387592);


--
-- Name: sale_results; Type: TABLE; Schema: barrel_db; Owner: -
--

CREATE TABLE barrel_db.sale_results (
    source_id text,
    hip text,
    horse text,
    sire text,
    dam text,
    consignor text,
    buyer text,
    price text,
    currency text,
    sale_name text,
    sale_date text,
    sale_location text,
    sex text,
    foal_date text,
    buyer_state text,
    result_status text,
    result_status_raw text,
    in_foal_to text,
    last_service_date text,
    is_aggregate text,
    result_note text,
    confidence text,
    source_url text,
    source_platform text,
    source_kind text,
    ven_id text,
    scraped_at text
);
ALTER TABLE ONLY barrel_db.sale_results ALTER COLUMN source_id SET (pg_attver=67217576472);
ALTER TABLE ONLY barrel_db.sale_results ALTER COLUMN hip SET (pg_attver=67217576472);
ALTER TABLE ONLY barrel_db.sale_results ALTER COLUMN horse SET (pg_attver=67217576472);
ALTER TABLE ONLY barrel_db.sale_results ALTER COLUMN sire SET (pg_attver=67217576472);
ALTER TABLE ONLY barrel_db.sale_results ALTER COLUMN dam SET (pg_attver=67217576472);
ALTER TABLE ONLY barrel_db.sale_results ALTER COLUMN consignor SET (pg_attver=67217576472);
ALTER TABLE ONLY barrel_db.sale_results ALTER COLUMN buyer SET (pg_attver=67217576472);
ALTER TABLE ONLY barrel_db.sale_results ALTER COLUMN price SET (pg_attver=67217576472);
ALTER TABLE ONLY barrel_db.sale_results ALTER COLUMN currency SET (pg_attver=67217576472);
ALTER TABLE ONLY barrel_db.sale_results ALTER COLUMN sale_name SET (pg_attver=67217576472);
ALTER TABLE ONLY barrel_db.sale_results ALTER COLUMN sale_date SET (pg_attver=67217576472);
ALTER TABLE ONLY barrel_db.sale_results ALTER COLUMN sale_location SET (pg_attver=67217576472);
ALTER TABLE ONLY barrel_db.sale_results ALTER COLUMN sex SET (pg_attver=67217576472);
ALTER TABLE ONLY barrel_db.sale_results ALTER COLUMN foal_date SET (pg_attver=67217576472);
ALTER TABLE ONLY barrel_db.sale_results ALTER COLUMN buyer_state SET (pg_attver=67217576472);
ALTER TABLE ONLY barrel_db.sale_results ALTER COLUMN result_status SET (pg_attver=67217576472);
ALTER TABLE ONLY barrel_db.sale_results ALTER COLUMN result_status_raw SET (pg_attver=67217576472);
ALTER TABLE ONLY barrel_db.sale_results ALTER COLUMN in_foal_to SET (pg_attver=67217576472);
ALTER TABLE ONLY barrel_db.sale_results ALTER COLUMN last_service_date SET (pg_attver=67217576472);
ALTER TABLE ONLY barrel_db.sale_results ALTER COLUMN is_aggregate SET (pg_attver=67217576472);
ALTER TABLE ONLY barrel_db.sale_results ALTER COLUMN result_note SET (pg_attver=67217576472);
ALTER TABLE ONLY barrel_db.sale_results ALTER COLUMN confidence SET (pg_attver=67217576472);
ALTER TABLE ONLY barrel_db.sale_results ALTER COLUMN source_url SET (pg_attver=67217576472);
ALTER TABLE ONLY barrel_db.sale_results ALTER COLUMN source_platform SET (pg_attver=67217576472);
ALTER TABLE ONLY barrel_db.sale_results ALTER COLUMN source_kind SET (pg_attver=67217576472);
ALTER TABLE ONLY barrel_db.sale_results ALTER COLUMN ven_id SET (pg_attver=67217576472);
ALTER TABLE ONLY barrel_db.sale_results ALTER COLUMN scraped_at SET (pg_attver=67217576472);


--
-- Name: sale_results_fasigtipton; Type: TABLE; Schema: barrel_db; Owner: -
--

CREATE TABLE barrel_db.sale_results_fasigtipton (
    source_id text,
    hip text,
    horse text,
    sire text,
    dam text,
    consignor text,
    buyer text,
    price text,
    currency text,
    sale_name text,
    sale_date text,
    sale_location text,
    sex text,
    foal_date text,
    buyer_state text,
    result_status text,
    result_status_raw text,
    in_foal_to text,
    last_service_date text,
    is_aggregate text,
    result_note text,
    confidence text,
    source_url text,
    source_platform text,
    source_kind text,
    ven_id text,
    scraped_at text
);
ALTER TABLE ONLY barrel_db.sale_results_fasigtipton ALTER COLUMN source_id SET (pg_attver=67233809128);
ALTER TABLE ONLY barrel_db.sale_results_fasigtipton ALTER COLUMN hip SET (pg_attver=67233809128);
ALTER TABLE ONLY barrel_db.sale_results_fasigtipton ALTER COLUMN horse SET (pg_attver=67233809128);
ALTER TABLE ONLY barrel_db.sale_results_fasigtipton ALTER COLUMN sire SET (pg_attver=67233809128);
ALTER TABLE ONLY barrel_db.sale_results_fasigtipton ALTER COLUMN dam SET (pg_attver=67233809128);
ALTER TABLE ONLY barrel_db.sale_results_fasigtipton ALTER COLUMN consignor SET (pg_attver=67233809128);
ALTER TABLE ONLY barrel_db.sale_results_fasigtipton ALTER COLUMN buyer SET (pg_attver=67233809128);
ALTER TABLE ONLY barrel_db.sale_results_fasigtipton ALTER COLUMN price SET (pg_attver=67233809128);
ALTER TABLE ONLY barrel_db.sale_results_fasigtipton ALTER COLUMN currency SET (pg_attver=67233809128);
ALTER TABLE ONLY barrel_db.sale_results_fasigtipton ALTER COLUMN sale_name SET (pg_attver=67233809128);
ALTER TABLE ONLY barrel_db.sale_results_fasigtipton ALTER COLUMN sale_date SET (pg_attver=67233809128);
ALTER TABLE ONLY barrel_db.sale_results_fasigtipton ALTER COLUMN sale_location SET (pg_attver=67233809128);
ALTER TABLE ONLY barrel_db.sale_results_fasigtipton ALTER COLUMN sex SET (pg_attver=67233809128);
ALTER TABLE ONLY barrel_db.sale_results_fasigtipton ALTER COLUMN foal_date SET (pg_attver=67233809128);
ALTER TABLE ONLY barrel_db.sale_results_fasigtipton ALTER COLUMN buyer_state SET (pg_attver=67233809128);
ALTER TABLE ONLY barrel_db.sale_results_fasigtipton ALTER COLUMN result_status SET (pg_attver=67233809128);
ALTER TABLE ONLY barrel_db.sale_results_fasigtipton ALTER COLUMN result_status_raw SET (pg_attver=67233809128);
ALTER TABLE ONLY barrel_db.sale_results_fasigtipton ALTER COLUMN in_foal_to SET (pg_attver=67233809128);
ALTER TABLE ONLY barrel_db.sale_results_fasigtipton ALTER COLUMN last_service_date SET (pg_attver=67233809128);
ALTER TABLE ONLY barrel_db.sale_results_fasigtipton ALTER COLUMN is_aggregate SET (pg_attver=67233809128);
ALTER TABLE ONLY barrel_db.sale_results_fasigtipton ALTER COLUMN result_note SET (pg_attver=67233809128);
ALTER TABLE ONLY barrel_db.sale_results_fasigtipton ALTER COLUMN confidence SET (pg_attver=67233809128);
ALTER TABLE ONLY barrel_db.sale_results_fasigtipton ALTER COLUMN source_url SET (pg_attver=67233809128);
ALTER TABLE ONLY barrel_db.sale_results_fasigtipton ALTER COLUMN source_platform SET (pg_attver=67233809128);
ALTER TABLE ONLY barrel_db.sale_results_fasigtipton ALTER COLUMN source_kind SET (pg_attver=67233809128);
ALTER TABLE ONLY barrel_db.sale_results_fasigtipton ALTER COLUMN ven_id SET (pg_attver=67233809128);
ALTER TABLE ONLY barrel_db.sale_results_fasigtipton ALTER COLUMN scraped_at SET (pg_attver=67233809128);


--
-- Name: sale_results_keeneland; Type: TABLE; Schema: barrel_db; Owner: -
--

CREATE TABLE barrel_db.sale_results_keeneland (
    source_id text,
    hip text,
    horse text,
    sire text,
    dam text,
    consignor text,
    buyer text,
    price text,
    currency text,
    sale_name text,
    sale_date text,
    sale_location text,
    sex text,
    foal_date text,
    buyer_state text,
    result_status text,
    result_status_raw text,
    in_foal_to text,
    last_service_date text,
    is_aggregate text,
    result_note text,
    confidence text,
    source_url text,
    source_platform text,
    source_kind text,
    ven_id text,
    scraped_at text
);
ALTER TABLE ONLY barrel_db.sale_results_keeneland ALTER COLUMN source_id SET (pg_attver=67245393600);
ALTER TABLE ONLY barrel_db.sale_results_keeneland ALTER COLUMN hip SET (pg_attver=67245393600);
ALTER TABLE ONLY barrel_db.sale_results_keeneland ALTER COLUMN horse SET (pg_attver=67245393600);
ALTER TABLE ONLY barrel_db.sale_results_keeneland ALTER COLUMN sire SET (pg_attver=67245393600);
ALTER TABLE ONLY barrel_db.sale_results_keeneland ALTER COLUMN dam SET (pg_attver=67245393600);
ALTER TABLE ONLY barrel_db.sale_results_keeneland ALTER COLUMN consignor SET (pg_attver=67245393600);
ALTER TABLE ONLY barrel_db.sale_results_keeneland ALTER COLUMN buyer SET (pg_attver=67245393600);
ALTER TABLE ONLY barrel_db.sale_results_keeneland ALTER COLUMN price SET (pg_attver=67245393600);
ALTER TABLE ONLY barrel_db.sale_results_keeneland ALTER COLUMN currency SET (pg_attver=67245393600);
ALTER TABLE ONLY barrel_db.sale_results_keeneland ALTER COLUMN sale_name SET (pg_attver=67245393600);
ALTER TABLE ONLY barrel_db.sale_results_keeneland ALTER COLUMN sale_date SET (pg_attver=67245393600);
ALTER TABLE ONLY barrel_db.sale_results_keeneland ALTER COLUMN sale_location SET (pg_attver=67245393600);
ALTER TABLE ONLY barrel_db.sale_results_keeneland ALTER COLUMN sex SET (pg_attver=67245393600);
ALTER TABLE ONLY barrel_db.sale_results_keeneland ALTER COLUMN foal_date SET (pg_attver=67245393600);
ALTER TABLE ONLY barrel_db.sale_results_keeneland ALTER COLUMN buyer_state SET (pg_attver=67245393600);
ALTER TABLE ONLY barrel_db.sale_results_keeneland ALTER COLUMN result_status SET (pg_attver=67245393600);
ALTER TABLE ONLY barrel_db.sale_results_keeneland ALTER COLUMN result_status_raw SET (pg_attver=67245393600);
ALTER TABLE ONLY barrel_db.sale_results_keeneland ALTER COLUMN in_foal_to SET (pg_attver=67245393600);
ALTER TABLE ONLY barrel_db.sale_results_keeneland ALTER COLUMN last_service_date SET (pg_attver=67245393600);
ALTER TABLE ONLY barrel_db.sale_results_keeneland ALTER COLUMN is_aggregate SET (pg_attver=67245393600);
ALTER TABLE ONLY barrel_db.sale_results_keeneland ALTER COLUMN result_note SET (pg_attver=67245393600);
ALTER TABLE ONLY barrel_db.sale_results_keeneland ALTER COLUMN confidence SET (pg_attver=67245393600);
ALTER TABLE ONLY barrel_db.sale_results_keeneland ALTER COLUMN source_url SET (pg_attver=67245393600);
ALTER TABLE ONLY barrel_db.sale_results_keeneland ALTER COLUMN source_platform SET (pg_attver=67245393600);
ALTER TABLE ONLY barrel_db.sale_results_keeneland ALTER COLUMN source_kind SET (pg_attver=67245393600);
ALTER TABLE ONLY barrel_db.sale_results_keeneland ALTER COLUMN ven_id SET (pg_attver=67245393600);
ALTER TABLE ONLY barrel_db.sale_results_keeneland ALTER COLUMN scraped_at SET (pg_attver=67245393600);


--
-- Name: sire_keys; Type: TABLE; Schema: barrel_db; Owner: -
--

CREATE TABLE barrel_db.sire_keys (
    sire_key text
);
ALTER TABLE ONLY barrel_db.sire_keys ALTER COLUMN sire_key SET (pg_attver=67326302840);


--
-- Name: stallion_breeding_status; Type: TABLE; Schema: barrel_db; Owner: -
--

CREATE TABLE barrel_db.stallion_breeding_status (
    source_id text,
    horse text,
    hip text,
    sale_name text,
    sale_date text,
    in_foal_to text,
    last_service_date text,
    confidence text,
    source_url text,
    source_platform text,
    source_kind text,
    scraped_at text
);
ALTER TABLE ONLY barrel_db.stallion_breeding_status ALTER COLUMN source_id SET (pg_attver=67214214536);
ALTER TABLE ONLY barrel_db.stallion_breeding_status ALTER COLUMN horse SET (pg_attver=67214214536);
ALTER TABLE ONLY barrel_db.stallion_breeding_status ALTER COLUMN hip SET (pg_attver=67214214536);
ALTER TABLE ONLY barrel_db.stallion_breeding_status ALTER COLUMN sale_name SET (pg_attver=67214214536);
ALTER TABLE ONLY barrel_db.stallion_breeding_status ALTER COLUMN sale_date SET (pg_attver=67214214536);
ALTER TABLE ONLY barrel_db.stallion_breeding_status ALTER COLUMN in_foal_to SET (pg_attver=67214214536);
ALTER TABLE ONLY barrel_db.stallion_breeding_status ALTER COLUMN last_service_date SET (pg_attver=67214214536);
ALTER TABLE ONLY barrel_db.stallion_breeding_status ALTER COLUMN confidence SET (pg_attver=67214214536);
ALTER TABLE ONLY barrel_db.stallion_breeding_status ALTER COLUMN source_url SET (pg_attver=67214214536);
ALTER TABLE ONLY barrel_db.stallion_breeding_status ALTER COLUMN source_platform SET (pg_attver=67214214536);
ALTER TABLE ONLY barrel_db.stallion_breeding_status ALTER COLUMN source_kind SET (pg_attver=67214214536);
ALTER TABLE ONLY barrel_db.stallion_breeding_status ALTER COLUMN scraped_at SET (pg_attver=67214214536);


--
-- Name: stallion_enrollment_conflicts; Type: TABLE; Schema: barrel_db; Owner: -
--

CREATE TABLE barrel_db.stallion_enrollment_conflicts (
    stallion text,
    program text,
    year text,
    statuses text,
    n_rows text,
    urls text
);
ALTER TABLE ONLY barrel_db.stallion_enrollment_conflicts ALTER COLUMN stallion SET (pg_attver=67214094912);
ALTER TABLE ONLY barrel_db.stallion_enrollment_conflicts ALTER COLUMN program SET (pg_attver=67214094912);
ALTER TABLE ONLY barrel_db.stallion_enrollment_conflicts ALTER COLUMN year SET (pg_attver=67214094912);
ALTER TABLE ONLY barrel_db.stallion_enrollment_conflicts ALTER COLUMN statuses SET (pg_attver=67214094912);
ALTER TABLE ONLY barrel_db.stallion_enrollment_conflicts ALTER COLUMN n_rows SET (pg_attver=67214094912);
ALTER TABLE ONLY barrel_db.stallion_enrollment_conflicts ALTER COLUMN urls SET (pg_attver=67214094912);


--
-- Name: stallion_incentive_enrollment; Type: TABLE; Schema: barrel_db; Owner: -
--

CREATE TABLE barrel_db.stallion_incentive_enrollment (
    source_id text,
    stallion text,
    program text,
    year text,
    owner_or_nominator text,
    status text,
    notes text,
    confidence text,
    source_url text,
    source_platform text,
    source_kind text,
    snapshot_timestamp text,
    wayback_url text,
    scraped_at text
);
ALTER TABLE ONLY barrel_db.stallion_incentive_enrollment ALTER COLUMN source_id SET (pg_attver=67208076848);
ALTER TABLE ONLY barrel_db.stallion_incentive_enrollment ALTER COLUMN stallion SET (pg_attver=67208076848);
ALTER TABLE ONLY barrel_db.stallion_incentive_enrollment ALTER COLUMN program SET (pg_attver=67208076848);
ALTER TABLE ONLY barrel_db.stallion_incentive_enrollment ALTER COLUMN year SET (pg_attver=67208076848);
ALTER TABLE ONLY barrel_db.stallion_incentive_enrollment ALTER COLUMN owner_or_nominator SET (pg_attver=67208076848);
ALTER TABLE ONLY barrel_db.stallion_incentive_enrollment ALTER COLUMN status SET (pg_attver=67208076848);
ALTER TABLE ONLY barrel_db.stallion_incentive_enrollment ALTER COLUMN notes SET (pg_attver=67208076848);
ALTER TABLE ONLY barrel_db.stallion_incentive_enrollment ALTER COLUMN confidence SET (pg_attver=67208076848);
ALTER TABLE ONLY barrel_db.stallion_incentive_enrollment ALTER COLUMN source_url SET (pg_attver=67208076848);
ALTER TABLE ONLY barrel_db.stallion_incentive_enrollment ALTER COLUMN source_platform SET (pg_attver=67208076848);
ALTER TABLE ONLY barrel_db.stallion_incentive_enrollment ALTER COLUMN source_kind SET (pg_attver=67208076848);
ALTER TABLE ONLY barrel_db.stallion_incentive_enrollment ALTER COLUMN snapshot_timestamp SET (pg_attver=67208076848);
ALTER TABLE ONLY barrel_db.stallion_incentive_enrollment ALTER COLUMN wayback_url SET (pg_attver=67208076848);
ALTER TABLE ONLY barrel_db.stallion_incentive_enrollment ALTER COLUMN scraped_at SET (pg_attver=67208076848);


--
-- Name: wpra_placings; Type: TABLE; Schema: barrel_db; Owner: -
--

CREATE TABLE barrel_db.wpra_placings (
    season integer,
    wpra_rodeo_id text,
    rodeo_label text,
    city text,
    state text,
    start_date text,
    end_date text,
    sanction_kind text,
    class_name text,
    go_label text,
    place text,
    rider text,
    rider_norm text,
    horse text,
    time_sec numeric,
    payoff numeric,
    points numeric,
    overlap_prca_api text,
    source_url text,
    source_file text
);
ALTER TABLE ONLY barrel_db.wpra_placings ALTER COLUMN season SET (pg_attver=65582568968);
ALTER TABLE ONLY barrel_db.wpra_placings ALTER COLUMN wpra_rodeo_id SET (pg_attver=65582568968);
ALTER TABLE ONLY barrel_db.wpra_placings ALTER COLUMN rodeo_label SET (pg_attver=65582568968);
ALTER TABLE ONLY barrel_db.wpra_placings ALTER COLUMN city SET (pg_attver=65582568968);
ALTER TABLE ONLY barrel_db.wpra_placings ALTER COLUMN state SET (pg_attver=65582568968);
ALTER TABLE ONLY barrel_db.wpra_placings ALTER COLUMN start_date SET (pg_attver=65582568968);
ALTER TABLE ONLY barrel_db.wpra_placings ALTER COLUMN end_date SET (pg_attver=65582568968);
ALTER TABLE ONLY barrel_db.wpra_placings ALTER COLUMN sanction_kind SET (pg_attver=65582568968);
ALTER TABLE ONLY barrel_db.wpra_placings ALTER COLUMN class_name SET (pg_attver=65582568968);
ALTER TABLE ONLY barrel_db.wpra_placings ALTER COLUMN go_label SET (pg_attver=65582568968);
ALTER TABLE ONLY barrel_db.wpra_placings ALTER COLUMN place SET (pg_attver=65582568968);
ALTER TABLE ONLY barrel_db.wpra_placings ALTER COLUMN rider SET (pg_attver=65582568968);
ALTER TABLE ONLY barrel_db.wpra_placings ALTER COLUMN rider_norm SET (pg_attver=65582568968);
ALTER TABLE ONLY barrel_db.wpra_placings ALTER COLUMN horse SET (pg_attver=65582568968);
ALTER TABLE ONLY barrel_db.wpra_placings ALTER COLUMN time_sec SET (pg_attver=65582568968);
ALTER TABLE ONLY barrel_db.wpra_placings ALTER COLUMN payoff SET (pg_attver=65582568968);
ALTER TABLE ONLY barrel_db.wpra_placings ALTER COLUMN points SET (pg_attver=65582568968);
ALTER TABLE ONLY barrel_db.wpra_placings ALTER COLUMN overlap_prca_api SET (pg_attver=65582568968);
ALTER TABLE ONLY barrel_db.wpra_placings ALTER COLUMN source_url SET (pg_attver=65582568968);
ALTER TABLE ONLY barrel_db.wpra_placings ALTER COLUMN source_file SET (pg_attver=65582568968);


--
-- Name: wpra_world_standings; Type: TABLE; Schema: barrel_db; Owner: -
--

CREATE TABLE barrel_db.wpra_world_standings (
    season integer NOT NULL,
    rank integer NOT NULL,
    name text NOT NULL,
    rider_norm text,
    hometown text,
    money numeric NOT NULL,
    rodeos integer,
    rookie boolean,
    source_url text NOT NULL,
    pulled_at timestamp with time zone NOT NULL
);
ALTER TABLE ONLY barrel_db.wpra_world_standings ALTER COLUMN season SET (pg_attver=85339035352);
ALTER TABLE ONLY barrel_db.wpra_world_standings ALTER COLUMN rank SET (pg_attver=85339035352);
ALTER TABLE ONLY barrel_db.wpra_world_standings ALTER COLUMN name SET (pg_attver=85339035352);
ALTER TABLE ONLY barrel_db.wpra_world_standings ALTER COLUMN rider_norm SET (pg_attver=85339035352);
ALTER TABLE ONLY barrel_db.wpra_world_standings ALTER COLUMN hometown SET (pg_attver=85339035352);
ALTER TABLE ONLY barrel_db.wpra_world_standings ALTER COLUMN money SET (pg_attver=85339035352);
ALTER TABLE ONLY barrel_db.wpra_world_standings ALTER COLUMN rodeos SET (pg_attver=85339035352);
ALTER TABLE ONLY barrel_db.wpra_world_standings ALTER COLUMN rookie SET (pg_attver=85339035352);
ALTER TABLE ONLY barrel_db.wpra_world_standings ALTER COLUMN source_url SET (pg_attver=85339035352);
ALTER TABLE ONLY barrel_db.wpra_world_standings ALTER COLUMN pulled_at SET (pg_attver=85339035352);


--
-- Name: xsource_drop; Type: TABLE; Schema: barrel_db; Owner: -
--

CREATE TABLE barrel_db.xsource_drop (
    keytype text,
    s text,
    d text,
    r text,
    h text,
    t numeric
);
ALTER TABLE ONLY barrel_db.xsource_drop ALTER COLUMN keytype SET (pg_attver=73970764184);
ALTER TABLE ONLY barrel_db.xsource_drop ALTER COLUMN s SET (pg_attver=73970764184);
ALTER TABLE ONLY barrel_db.xsource_drop ALTER COLUMN d SET (pg_attver=73970764184);
ALTER TABLE ONLY barrel_db.xsource_drop ALTER COLUMN r SET (pg_attver=73970764184);
ALTER TABLE ONLY barrel_db.xsource_drop ALTER COLUMN h SET (pg_attver=73970764184);
ALTER TABLE ONLY barrel_db.xsource_drop ALTER COLUMN t SET (pg_attver=73970764184);


--
-- Name: TABLE xsource_drop; Type: COMMENT; Schema: barrel_db; Owner: -
--

COMMENT ON TABLE barrel_db.xsource_drop IS 'Runs that appear on 2+ sites. One copy per twin group is kept (highest payout, then source name); the rows listed here are the extra copies, excluded by view results_xdedup.';


--
-- Name: events; Type: TABLE; Schema: equine_db; Owner: -
--

CREATE TABLE equine_db.events (
    id bigint NOT NULL,
    source_key text NOT NULL,
    name text NOT NULL,
    association_id bigint,
    program_id bigint,
    producer_name text,
    venue text,
    city text,
    state text,
    country text,
    start_date date,
    end_date date,
    year integer,
    discipline_ids text[] DEFAULT '{}'::text[] NOT NULL,
    added_money numeric(14,2),
    total_paid numeric(14,2),
    currency text DEFAULT 'USD'::text,
    source_id bigint,
    source_url text,
    status equine_db.row_status DEFAULT 'official'::equine_db.row_status NOT NULL,
    extra jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_by uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    trust_level smallint,
    evidence_ids bigint[] DEFAULT '{}'::bigint[] NOT NULL,
    lock_level smallint DEFAULT 0 NOT NULL,
    CONSTRAINT events_trust_level_check CHECK (((trust_level >= 1) AND (trust_level <= 5)))
);
ALTER TABLE ONLY equine_db.events ALTER COLUMN id SET (pg_attver=68116858232);
ALTER TABLE ONLY equine_db.events ALTER COLUMN source_key SET (pg_attver=68116858232);
ALTER TABLE ONLY equine_db.events ALTER COLUMN name SET (pg_attver=68116858232);
ALTER TABLE ONLY equine_db.events ALTER COLUMN association_id SET (pg_attver=68116858232);
ALTER TABLE ONLY equine_db.events ALTER COLUMN program_id SET (pg_attver=68116858232);
ALTER TABLE ONLY equine_db.events ALTER COLUMN producer_name SET (pg_attver=68116858232);
ALTER TABLE ONLY equine_db.events ALTER COLUMN venue SET (pg_attver=68116858232);
ALTER TABLE ONLY equine_db.events ALTER COLUMN city SET (pg_attver=68116858232);
ALTER TABLE ONLY equine_db.events ALTER COLUMN state SET (pg_attver=68116858232);
ALTER TABLE ONLY equine_db.events ALTER COLUMN country SET (pg_attver=68116858232);
ALTER TABLE ONLY equine_db.events ALTER COLUMN start_date SET (pg_attver=68116858232);
ALTER TABLE ONLY equine_db.events ALTER COLUMN end_date SET (pg_attver=68116858232);
ALTER TABLE ONLY equine_db.events ALTER COLUMN year SET (pg_attver=68116858232);
ALTER TABLE ONLY equine_db.events ALTER COLUMN discipline_ids SET (pg_attver=68116858232);
ALTER TABLE ONLY equine_db.events ALTER COLUMN added_money SET (pg_attver=68116858232);
ALTER TABLE ONLY equine_db.events ALTER COLUMN total_paid SET (pg_attver=68116858232);
ALTER TABLE ONLY equine_db.events ALTER COLUMN currency SET (pg_attver=68116858232);
ALTER TABLE ONLY equine_db.events ALTER COLUMN source_id SET (pg_attver=68116858232);
ALTER TABLE ONLY equine_db.events ALTER COLUMN source_url SET (pg_attver=68116858232);
ALTER TABLE ONLY equine_db.events ALTER COLUMN status SET (pg_attver=68116858232);
ALTER TABLE ONLY equine_db.events ALTER COLUMN extra SET (pg_attver=68116858232);
ALTER TABLE ONLY equine_db.events ALTER COLUMN created_by SET (pg_attver=68116858232);
ALTER TABLE ONLY equine_db.events ALTER COLUMN created_at SET (pg_attver=68116858232);
ALTER TABLE ONLY equine_db.events ALTER COLUMN trust_level SET (pg_attver=73059396200);
ALTER TABLE ONLY equine_db.events ALTER COLUMN evidence_ids SET (pg_attver=73059432824);
ALTER TABLE ONLY equine_db.events ALTER COLUMN lock_level SET (pg_attver=73059435024);

ALTER TABLE ONLY equine_db.events FORCE ROW LEVEL SECURITY;


--
-- Name: results; Type: TABLE; Schema: equine_db; Owner: -
--

CREATE TABLE equine_db.results (
    id bigint NOT NULL,
    source_row_key text NOT NULL,
    event_id bigint,
    event_class_id bigint,
    discipline_id text NOT NULL,
    horse_id bigint,
    rider_id bigint,
    owner_id bigint,
    breeder_id bigint,
    trainer_id bigint,
    horse_name_raw text,
    rider_name_raw text,
    owner_name_raw text,
    sire_name_raw text,
    dam_name_raw text,
    place integer,
    place_raw text,
    time_sec numeric(10,3),
    score numeric(10,3),
    points numeric(12,3),
    payout numeric(14,2),
    currency text DEFAULT 'USD'::text,
    row_type text,
    source_id bigint,
    source_url text,
    status equine_db.row_status DEFAULT 'official'::equine_db.row_status NOT NULL,
    extra jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_by uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    trust_level smallint,
    evidence_ids bigint[] DEFAULT '{}'::bigint[] NOT NULL,
    lock_level smallint DEFAULT 0 NOT NULL,
    CONSTRAINT results_trust_level_check CHECK (((trust_level >= 1) AND (trust_level <= 5)))
);
ALTER TABLE ONLY equine_db.results ALTER COLUMN id SET (pg_attver=68117096232);
ALTER TABLE ONLY equine_db.results ALTER COLUMN source_row_key SET (pg_attver=68117096232);
ALTER TABLE ONLY equine_db.results ALTER COLUMN event_id SET (pg_attver=68117096232);
ALTER TABLE ONLY equine_db.results ALTER COLUMN event_class_id SET (pg_attver=68117096232);
ALTER TABLE ONLY equine_db.results ALTER COLUMN discipline_id SET (pg_attver=68117096232);
ALTER TABLE ONLY equine_db.results ALTER COLUMN horse_id SET (pg_attver=68117096232);
ALTER TABLE ONLY equine_db.results ALTER COLUMN rider_id SET (pg_attver=68117096232);
ALTER TABLE ONLY equine_db.results ALTER COLUMN owner_id SET (pg_attver=68117096232);
ALTER TABLE ONLY equine_db.results ALTER COLUMN breeder_id SET (pg_attver=68117096232);
ALTER TABLE ONLY equine_db.results ALTER COLUMN trainer_id SET (pg_attver=68117096232);
ALTER TABLE ONLY equine_db.results ALTER COLUMN horse_name_raw SET (pg_attver=68117096232);
ALTER TABLE ONLY equine_db.results ALTER COLUMN rider_name_raw SET (pg_attver=68117096232);
ALTER TABLE ONLY equine_db.results ALTER COLUMN owner_name_raw SET (pg_attver=68117096232);
ALTER TABLE ONLY equine_db.results ALTER COLUMN sire_name_raw SET (pg_attver=68117096232);
ALTER TABLE ONLY equine_db.results ALTER COLUMN dam_name_raw SET (pg_attver=68117096232);
ALTER TABLE ONLY equine_db.results ALTER COLUMN place SET (pg_attver=68117096232);
ALTER TABLE ONLY equine_db.results ALTER COLUMN place_raw SET (pg_attver=68117096232);
ALTER TABLE ONLY equine_db.results ALTER COLUMN time_sec SET (pg_attver=68117096232);
ALTER TABLE ONLY equine_db.results ALTER COLUMN score SET (pg_attver=68117096232);
ALTER TABLE ONLY equine_db.results ALTER COLUMN points SET (pg_attver=68117096232);
ALTER TABLE ONLY equine_db.results ALTER COLUMN payout SET (pg_attver=68117096232);
ALTER TABLE ONLY equine_db.results ALTER COLUMN currency SET (pg_attver=68117096232);
ALTER TABLE ONLY equine_db.results ALTER COLUMN row_type SET (pg_attver=68117096232);
ALTER TABLE ONLY equine_db.results ALTER COLUMN source_id SET (pg_attver=68117096232);
ALTER TABLE ONLY equine_db.results ALTER COLUMN source_url SET (pg_attver=68117096232);
ALTER TABLE ONLY equine_db.results ALTER COLUMN status SET (pg_attver=68117096232);
ALTER TABLE ONLY equine_db.results ALTER COLUMN extra SET (pg_attver=68117096232);
ALTER TABLE ONLY equine_db.results ALTER COLUMN created_by SET (pg_attver=68117096232);
ALTER TABLE ONLY equine_db.results ALTER COLUMN created_at SET (pg_attver=68117096232);
ALTER TABLE ONLY equine_db.results ALTER COLUMN trust_level SET (pg_attver=72989287672);
ALTER TABLE ONLY equine_db.results ALTER COLUMN evidence_ids SET (pg_attver=73059300864);
ALTER TABLE ONLY equine_db.results ALTER COLUMN lock_level SET (pg_attver=73059303040);

ALTER TABLE ONLY equine_db.results FORCE ROW LEVEL SECURITY;


--
-- Name: COLUMN results.trust_level; Type: COMMENT; Schema: equine_db; Owner: -
--

COMMENT ON COLUMN equine_db.results.trust_level IS '1 association, 2 producer, 3 published source with URL, 4 community with proof, 5 community without proof';


--
-- Name: history_results; Type: TABLE; Schema: prca_db; Owner: -
--

CREATE TABLE prca_db.history_results (
    source_id text NOT NULL,
    season integer,
    rodeo_id text,
    event_code text,
    go_round text,
    place text,
    contestant_id text,
    contestant_name text,
    hometown text,
    team_id text,
    partner_id text,
    mark numeric,
    money numeric,
    stock_name text,
    source text
);
ALTER TABLE ONLY prca_db.history_results ALTER COLUMN source_id SET (pg_attver=67758437736);
ALTER TABLE ONLY prca_db.history_results ALTER COLUMN season SET (pg_attver=67758437736);
ALTER TABLE ONLY prca_db.history_results ALTER COLUMN rodeo_id SET (pg_attver=67758437736);
ALTER TABLE ONLY prca_db.history_results ALTER COLUMN event_code SET (pg_attver=67758437736);
ALTER TABLE ONLY prca_db.history_results ALTER COLUMN go_round SET (pg_attver=67758437736);
ALTER TABLE ONLY prca_db.history_results ALTER COLUMN place SET (pg_attver=67758437736);
ALTER TABLE ONLY prca_db.history_results ALTER COLUMN contestant_id SET (pg_attver=67758437736);
ALTER TABLE ONLY prca_db.history_results ALTER COLUMN contestant_name SET (pg_attver=67758437736);
ALTER TABLE ONLY prca_db.history_results ALTER COLUMN hometown SET (pg_attver=67758437736);
ALTER TABLE ONLY prca_db.history_results ALTER COLUMN team_id SET (pg_attver=67758437736);
ALTER TABLE ONLY prca_db.history_results ALTER COLUMN partner_id SET (pg_attver=67758437736);
ALTER TABLE ONLY prca_db.history_results ALTER COLUMN mark SET (pg_attver=67758437736);
ALTER TABLE ONLY prca_db.history_results ALTER COLUMN money SET (pg_attver=67758437736);
ALTER TABLE ONLY prca_db.history_results ALTER COLUMN stock_name SET (pg_attver=67758437736);
ALTER TABLE ONLY prca_db.history_results ALTER COLUMN source SET (pg_attver=67758437736);


--
-- Name: runs; Type: TABLE; Schema: prca_db; Owner: -
--

CREATE TABLE prca_db.runs (
    season integer,
    event_code text,
    rodeo_id text,
    go_round text,
    round_type text,
    contestant_id text,
    contestant_name text,
    hometown text,
    role text,
    partner_native_id text,
    team_id text,
    mark numeric,
    mark_type text,
    run_tag text,
    place text,
    payoff_grid numeric,
    paid text,
    stock_name text,
    stock_contractor text,
    ride_timestamp text,
    draw_order text,
    source_file text,
    source text
);
ALTER TABLE ONLY prca_db.runs ALTER COLUMN season SET (pg_attver=67444483752);
ALTER TABLE ONLY prca_db.runs ALTER COLUMN event_code SET (pg_attver=67444483752);
ALTER TABLE ONLY prca_db.runs ALTER COLUMN rodeo_id SET (pg_attver=67444483752);
ALTER TABLE ONLY prca_db.runs ALTER COLUMN go_round SET (pg_attver=67444483752);
ALTER TABLE ONLY prca_db.runs ALTER COLUMN round_type SET (pg_attver=67444483752);
ALTER TABLE ONLY prca_db.runs ALTER COLUMN contestant_id SET (pg_attver=67444483752);
ALTER TABLE ONLY prca_db.runs ALTER COLUMN contestant_name SET (pg_attver=67444483752);
ALTER TABLE ONLY prca_db.runs ALTER COLUMN hometown SET (pg_attver=67444483752);
ALTER TABLE ONLY prca_db.runs ALTER COLUMN role SET (pg_attver=67444483752);
ALTER TABLE ONLY prca_db.runs ALTER COLUMN partner_native_id SET (pg_attver=67444483752);
ALTER TABLE ONLY prca_db.runs ALTER COLUMN team_id SET (pg_attver=67444483752);
ALTER TABLE ONLY prca_db.runs ALTER COLUMN mark SET (pg_attver=67444483752);
ALTER TABLE ONLY prca_db.runs ALTER COLUMN mark_type SET (pg_attver=67444483752);
ALTER TABLE ONLY prca_db.runs ALTER COLUMN run_tag SET (pg_attver=67444483752);
ALTER TABLE ONLY prca_db.runs ALTER COLUMN place SET (pg_attver=67444483752);
ALTER TABLE ONLY prca_db.runs ALTER COLUMN payoff_grid SET (pg_attver=67444483752);
ALTER TABLE ONLY prca_db.runs ALTER COLUMN paid SET (pg_attver=67444483752);
ALTER TABLE ONLY prca_db.runs ALTER COLUMN stock_name SET (pg_attver=67444483752);
ALTER TABLE ONLY prca_db.runs ALTER COLUMN stock_contractor SET (pg_attver=67444483752);
ALTER TABLE ONLY prca_db.runs ALTER COLUMN ride_timestamp SET (pg_attver=67444483752);
ALTER TABLE ONLY prca_db.runs ALTER COLUMN draw_order SET (pg_attver=67444483752);
ALTER TABLE ONLY prca_db.runs ALTER COLUMN source_file SET (pg_attver=67444483752);
ALTER TABLE ONLY prca_db.runs ALTER COLUMN source SET (pg_attver=67444483752);


--
-- Name: gbf_results; Type: TABLE; Schema: roping_db; Owner: -
--

CREATE TABLE roping_db.gbf_results (
    source_id text NOT NULL,
    event text,
    year integer,
    class_name text,
    round text,
    place text,
    rider text,
    horse text,
    sire text,
    dam text,
    owner text,
    time_sec numeric,
    money numeric,
    source_url text,
    fetched_at timestamp with time zone,
    score numeric,
    notes text
);
ALTER TABLE ONLY roping_db.gbf_results ALTER COLUMN source_id SET (pg_attver=69607644328);
ALTER TABLE ONLY roping_db.gbf_results ALTER COLUMN event SET (pg_attver=69607644328);
ALTER TABLE ONLY roping_db.gbf_results ALTER COLUMN year SET (pg_attver=69607644328);
ALTER TABLE ONLY roping_db.gbf_results ALTER COLUMN class_name SET (pg_attver=69607644328);
ALTER TABLE ONLY roping_db.gbf_results ALTER COLUMN round SET (pg_attver=69607644328);
ALTER TABLE ONLY roping_db.gbf_results ALTER COLUMN place SET (pg_attver=69607644328);
ALTER TABLE ONLY roping_db.gbf_results ALTER COLUMN rider SET (pg_attver=69607644328);
ALTER TABLE ONLY roping_db.gbf_results ALTER COLUMN horse SET (pg_attver=69607644328);
ALTER TABLE ONLY roping_db.gbf_results ALTER COLUMN sire SET (pg_attver=69607644328);
ALTER TABLE ONLY roping_db.gbf_results ALTER COLUMN dam SET (pg_attver=69607644328);
ALTER TABLE ONLY roping_db.gbf_results ALTER COLUMN owner SET (pg_attver=69607644328);
ALTER TABLE ONLY roping_db.gbf_results ALTER COLUMN time_sec SET (pg_attver=69607644328);
ALTER TABLE ONLY roping_db.gbf_results ALTER COLUMN money SET (pg_attver=69607644328);
ALTER TABLE ONLY roping_db.gbf_results ALTER COLUMN source_url SET (pg_attver=69607644328);
ALTER TABLE ONLY roping_db.gbf_results ALTER COLUMN fetched_at SET (pg_attver=69607644328);
ALTER TABLE ONLY roping_db.gbf_results ALTER COLUMN score SET (pg_attver=69607644328);
ALTER TABLE ONLY roping_db.gbf_results ALTER COLUMN notes SET (pg_attver=69607644328);


--
-- Name: jackpot_results; Type: TABLE; Schema: roping_db; Owner: -
--

CREATE TABLE roping_db.jackpot_results (
    source_id text NOT NULL,
    association text,
    event_id text,
    class_name text,
    round text,
    place text,
    header text,
    header_hometown text,
    header_number text,
    heeler text,
    heeler_hometown text,
    heeler_number text,
    time_sec numeric,
    money numeric,
    other jsonb,
    source_url text,
    fetched_at timestamp with time zone
);
ALTER TABLE ONLY roping_db.jackpot_results ALTER COLUMN source_id SET (pg_attver=68906552576);
ALTER TABLE ONLY roping_db.jackpot_results ALTER COLUMN association SET (pg_attver=68906552576);
ALTER TABLE ONLY roping_db.jackpot_results ALTER COLUMN event_id SET (pg_attver=68906552576);
ALTER TABLE ONLY roping_db.jackpot_results ALTER COLUMN class_name SET (pg_attver=68906552576);
ALTER TABLE ONLY roping_db.jackpot_results ALTER COLUMN round SET (pg_attver=68906552576);
ALTER TABLE ONLY roping_db.jackpot_results ALTER COLUMN place SET (pg_attver=68906552576);
ALTER TABLE ONLY roping_db.jackpot_results ALTER COLUMN header SET (pg_attver=68906552576);
ALTER TABLE ONLY roping_db.jackpot_results ALTER COLUMN header_hometown SET (pg_attver=68906552576);
ALTER TABLE ONLY roping_db.jackpot_results ALTER COLUMN header_number SET (pg_attver=68906552576);
ALTER TABLE ONLY roping_db.jackpot_results ALTER COLUMN heeler SET (pg_attver=68906552576);
ALTER TABLE ONLY roping_db.jackpot_results ALTER COLUMN heeler_hometown SET (pg_attver=68906552576);
ALTER TABLE ONLY roping_db.jackpot_results ALTER COLUMN heeler_number SET (pg_attver=68906552576);
ALTER TABLE ONLY roping_db.jackpot_results ALTER COLUMN time_sec SET (pg_attver=68906552576);
ALTER TABLE ONLY roping_db.jackpot_results ALTER COLUMN money SET (pg_attver=68906552576);
ALTER TABLE ONLY roping_db.jackpot_results ALTER COLUMN other SET (pg_attver=68906552576);
ALTER TABLE ONLY roping_db.jackpot_results ALTER COLUMN source_url SET (pg_attver=68906552576);
ALTER TABLE ONLY roping_db.jackpot_results ALTER COLUMN fetched_at SET (pg_attver=68906552576);


--
-- Name: riata_results; Type: TABLE; Schema: roping_db; Owner: -
--

CREATE TABLE roping_db.riata_results (
    source_id text NOT NULL,
    year integer,
    event text,
    class_name text,
    round text,
    place text,
    time_sec numeric,
    money numeric,
    header text,
    header_horse text,
    header_horse_sire text,
    heeler text,
    heeler_horse text,
    heeler_horse_sire text,
    other jsonb,
    source_url text,
    fetched_at timestamp with time zone
);
ALTER TABLE ONLY roping_db.riata_results ALTER COLUMN source_id SET (pg_attver=69606686008);
ALTER TABLE ONLY roping_db.riata_results ALTER COLUMN year SET (pg_attver=69606686008);
ALTER TABLE ONLY roping_db.riata_results ALTER COLUMN event SET (pg_attver=69606686008);
ALTER TABLE ONLY roping_db.riata_results ALTER COLUMN class_name SET (pg_attver=69606686008);
ALTER TABLE ONLY roping_db.riata_results ALTER COLUMN round SET (pg_attver=69606686008);
ALTER TABLE ONLY roping_db.riata_results ALTER COLUMN place SET (pg_attver=69606686008);
ALTER TABLE ONLY roping_db.riata_results ALTER COLUMN time_sec SET (pg_attver=69606686008);
ALTER TABLE ONLY roping_db.riata_results ALTER COLUMN money SET (pg_attver=69606686008);
ALTER TABLE ONLY roping_db.riata_results ALTER COLUMN header SET (pg_attver=69606686008);
ALTER TABLE ONLY roping_db.riata_results ALTER COLUMN header_horse SET (pg_attver=69606686008);
ALTER TABLE ONLY roping_db.riata_results ALTER COLUMN header_horse_sire SET (pg_attver=69606686008);
ALTER TABLE ONLY roping_db.riata_results ALTER COLUMN heeler SET (pg_attver=69606686008);
ALTER TABLE ONLY roping_db.riata_results ALTER COLUMN heeler_horse SET (pg_attver=69606686008);
ALTER TABLE ONLY roping_db.riata_results ALTER COLUMN heeler_horse_sire SET (pg_attver=69606686008);
ALTER TABLE ONLY roping_db.riata_results ALTER COLUMN other SET (pg_attver=69606686008);
ALTER TABLE ONLY roping_db.riata_results ALTER COLUMN source_url SET (pg_attver=69606686008);
ALTER TABLE ONLY roping_db.riata_results ALTER COLUMN fetched_at SET (pg_attver=69606686008);


--
-- Name: wpra_breakaway; Type: TABLE; Schema: roping_db; Owner: -
--

CREATE TABLE roping_db.wpra_breakaway (
    season integer,
    wpra_rodeo_id text,
    rodeo_label text,
    city text,
    state text,
    start_date text,
    end_date text,
    sanction_kind text,
    class_name text,
    go_label text,
    place text,
    roper_name text,
    rider_norm text,
    horse text,
    time_sec numeric,
    payoff numeric,
    points numeric,
    source_url text,
    source_file text
);
ALTER TABLE ONLY roping_db.wpra_breakaway ALTER COLUMN season SET (pg_attver=67758588760);
ALTER TABLE ONLY roping_db.wpra_breakaway ALTER COLUMN wpra_rodeo_id SET (pg_attver=67758588760);
ALTER TABLE ONLY roping_db.wpra_breakaway ALTER COLUMN rodeo_label SET (pg_attver=67758588760);
ALTER TABLE ONLY roping_db.wpra_breakaway ALTER COLUMN city SET (pg_attver=67758588760);
ALTER TABLE ONLY roping_db.wpra_breakaway ALTER COLUMN state SET (pg_attver=67758588760);
ALTER TABLE ONLY roping_db.wpra_breakaway ALTER COLUMN start_date SET (pg_attver=67758588760);
ALTER TABLE ONLY roping_db.wpra_breakaway ALTER COLUMN end_date SET (pg_attver=67758588760);
ALTER TABLE ONLY roping_db.wpra_breakaway ALTER COLUMN sanction_kind SET (pg_attver=67758588760);
ALTER TABLE ONLY roping_db.wpra_breakaway ALTER COLUMN class_name SET (pg_attver=67758588760);
ALTER TABLE ONLY roping_db.wpra_breakaway ALTER COLUMN go_label SET (pg_attver=67758588760);
ALTER TABLE ONLY roping_db.wpra_breakaway ALTER COLUMN place SET (pg_attver=67758588760);
ALTER TABLE ONLY roping_db.wpra_breakaway ALTER COLUMN roper_name SET (pg_attver=67758588760);
ALTER TABLE ONLY roping_db.wpra_breakaway ALTER COLUMN rider_norm SET (pg_attver=67758588760);
ALTER TABLE ONLY roping_db.wpra_breakaway ALTER COLUMN horse SET (pg_attver=67758588760);
ALTER TABLE ONLY roping_db.wpra_breakaway ALTER COLUMN time_sec SET (pg_attver=67758588760);
ALTER TABLE ONLY roping_db.wpra_breakaway ALTER COLUMN payoff SET (pg_attver=67758588760);
ALTER TABLE ONLY roping_db.wpra_breakaway ALTER COLUMN points SET (pg_attver=67758588760);
ALTER TABLE ONLY roping_db.wpra_breakaway ALTER COLUMN source_url SET (pg_attver=67758588760);
ALTER TABLE ONLY roping_db.wpra_breakaway ALTER COLUMN source_file SET (pg_attver=67758588760);


--
-- Name: equine_results_map; Type: VIEW; Schema: roping_db; Owner: -
--

CREATE VIEW roping_db.equine_results_map WITH (security_invoker='true') AS
 SELECT (source_row_key ||
        CASE
            WHEN (count(*) OVER (PARTITION BY u.source_row_key) > 1) THEN (':'::text || row_number() OVER (PARTITION BY u.source_row_key ORDER BY (extra)::text, payout))
            ELSE ''::text
        END) AS source_row_key,
    event_key,
    discipline_id,
    horse_name_raw,
    rider_name_raw,
    owner_name_raw,
    place,
    place_raw,
    time_sec,
    score,
    points,
    payout,
    currency,
    row_type,
    source_url,
    extra
   FROM ( WITH d(code, discipline_id) AS (
                 VALUES ('TR'::text,'team_roping'::text), ('TD'::text,'tie_down_roping'::text), ('LB'::text,'breakaway_roping'::text), ('SR'::text,'steer_roping'::text), ('SW'::text,'steer_wrestling'::text), ('BB'::text,'bareback'::text), ('SB'::text,'saddle_bronc'::text), ('BR'::text,'bull_riding'::text), ('GB'::text,'barrel_racing'::text)
                )
         SELECT ((((((((((('prca_run:'::text || r.season) || ':'::text) || r.rodeo_id) || ':'::text) || r.event_code) || ':'::text) || COALESCE(r.go_round, ''::text)) || ':'::text) || COALESCE(r.round_type, ''::text)) || ':'::text) || COALESCE(r.contestant_id, ''::text)) AS source_row_key,
            ('prca:'::text || r.rodeo_id) AS event_key,
                CASE
                    WHEN ((r.event_code = 'TR'::text) AND (r.role ~~ 'HEADER%'::text)) THEN 'team_roping_heading'::text
                    WHEN ((r.event_code = 'TR'::text) AND (r.role ~~ 'HEELER%'::text)) THEN 'team_roping_heeling'::text
                    ELSE d.discipline_id
                END AS discipline_id,
            NULL::text AS horse_name_raw,
            r.contestant_name AS rider_name_raw,
            NULL::text AS owner_name_raw,
                CASE
                    WHEN (r.place ~ '^\d+$'::text) THEN (r.place)::integer
                    ELSE NULL::integer
                END AS place,
            r.place AS place_raw,
                CASE
                    WHEN (r.mark_type = 'TIME'::text) THEN r.mark
                    ELSE NULL::numeric
                END AS time_sec,
                CASE
                    WHEN (r.mark_type <> 'TIME'::text) THEN r.mark
                    ELSE NULL::numeric
                END AS score,
            NULL::numeric AS points,
            r.payoff_grid AS payout,
            'USD'::text AS currency,
            'run'::text AS row_type,
            NULL::text AS source_url,
            jsonb_build_object('go_round', r.go_round, 'round_type', r.round_type, 'team_id', r.team_id, 'role', r.role, 'partner_id', r.partner_native_id, 'stock', r.stock_name, 'season', r.season) AS extra
           FROM (prca_db.runs r
             JOIN d ON ((d.code = r.event_code)))
        UNION ALL
         SELECT ('prca_hist:'::text || h.source_id),
            ('prca:'::text || h.rodeo_id),
            d.discipline_id,
            NULL::text,
            h.contestant_name,
            NULL::text,
                CASE
                    WHEN (h.place ~ '^\d+$'::text) THEN (h.place)::integer
                    ELSE NULL::integer
                END AS "case",
            h.place,
                CASE
                    WHEN (h.event_code <> ALL (ARRAY['BB'::text, 'SB'::text, 'BR'::text])) THEN h.mark
                    ELSE NULL::numeric
                END AS "case",
                CASE
                    WHEN (h.event_code = ANY (ARRAY['BB'::text, 'SB'::text, 'BR'::text])) THEN h.mark
                    ELSE NULL::numeric
                END AS "case",
            NULL::numeric,
            h.money,
            'USD'::text,
            'result'::text,
            NULL::text,
            jsonb_build_object('go_round', h.go_round, 'team_id', h.team_id, 'stock', h.stock_name, 'season', h.season) AS jsonb_build_object
           FROM (prca_db.history_results h
             JOIN d ON ((d.code = h.event_code)))
        UNION ALL
         SELECT ((('wpra_lb:'::text || COALESCE(w.source_file, ''::text)) || ':'::text) || md5(concat_ws('|'::text, w.wpra_rodeo_id, w.class_name, w.go_label, w.place, w.roper_name))),
            ('wpra:'::text || w.wpra_rodeo_id),
            'breakaway_roping'::text,
            NULLIF(w.horse, ''::text) AS "nullif",
            w.roper_name,
            NULL::text,
                CASE
                    WHEN (w.place ~ '^\d+$'::text) THEN (w.place)::integer
                    ELSE NULL::integer
                END AS "case",
            w.place,
            w.time_sec,
            NULL::numeric,
            w.points,
            w.payoff,
            'USD'::text,
            'placing'::text,
            w.source_url,
            jsonb_build_object('go', w.go_label, 'class', w.class_name, 'season', w.season) AS jsonb_build_object
           FROM roping_db.wpra_breakaway w
        UNION ALL
         SELECT ('riata:'::text || x.source_id),
            ((('riata:'::text || x.year) || ':'::text) || x.event),
                CASE
                    WHEN (COALESCE(x.heeler, ''::text) <> ''::text) THEN 'team_roping_heading'::text
                    ELSE 'team_roping'::text
                END AS "case",
            x.header_horse,
            x.header,
            NULL::text,
                CASE
                    WHEN (x.place ~ '^\d+$'::text) THEN (x.place)::integer
                    ELSE NULL::integer
                END AS "case",
            x.place,
            x.time_sec,
            NULL::numeric,
            NULL::numeric,
            x.money,
            'USD'::text,
            'placing'::text,
            x.source_url,
            jsonb_build_object('class', x.class_name, 'round', x.round, 'heeler', x.heeler, 'heeler_horse', x.heeler_horse, 'header_horse_sire', x.header_horse_sire, 'heeler_horse_sire', x.heeler_horse_sire) AS jsonb_build_object
           FROM roping_db.riata_results x
        UNION ALL
         SELECT (('riata:'::text || x.source_id) || ':heel'::text),
            ((('riata:'::text || x.year) || ':'::text) || x.event),
            'team_roping_heeling'::text,
            x.heeler_horse,
            x.heeler,
            NULL::text,
                CASE
                    WHEN (x.place ~ '^\d+$'::text) THEN (x.place)::integer
                    ELSE NULL::integer
                END AS "case",
            x.place,
            x.time_sec,
            NULL::numeric,
            NULL::numeric,
            NULL::numeric AS "numeric",
            'USD'::text,
            'placing'::text,
            x.source_url,
            jsonb_build_object('class', x.class_name, 'round', x.round, 'header', x.header, 'header_horse', x.header_horse, 'header_horse_sire', x.header_horse_sire, 'heeler_horse_sire', x.heeler_horse_sire, 'team_money', x.money, 'payout_on_header_row', true) AS jsonb_build_object
           FROM roping_db.riata_results x
          WHERE (COALESCE(x.heeler, ''::text) <> ''::text)
        UNION ALL
         SELECT ('gbf:'::text || g.source_id),
            ((('gbf:'::text || g.year) || ':'::text) || g.event),
                CASE
                    WHEN (g.class_name ~* 'tie|calf'::text) THEN 'tie_down_roping'::text
                    WHEN (g.class_name ~* 'breakaway'::text) THEN 'breakaway_roping'::text
                    WHEN (g.class_name ~* 'head'::text) THEN 'team_roping_heading'::text
                    WHEN (g.class_name ~* 'heel'::text) THEN 'team_roping_heeling'::text
                    ELSE 'team_roping'::text
                END AS "case",
            g.horse,
            g.rider,
            g.owner,
                CASE
                    WHEN (g.place ~ '^\d+$'::text) THEN (g.place)::integer
                    ELSE NULL::integer
                END AS "case",
            g.place,
            NULL::numeric,
            g.score,
            NULL::numeric,
            g.money,
            'USD'::text,
            'placing'::text,
            g.source_url,
            jsonb_build_object('class', g.class_name, 'round', g.round, 'sire', g.sire, 'dam', g.dam) AS jsonb_build_object
           FROM roping_db.gbf_results g
        UNION ALL
         SELECT ('jackpot:'::text || j.source_id),
            ((lower(j.association) || ':'::text) || j.event_id),
            'team_roping_heading'::text,
            NULL::text,
            j.header,
            NULL::text,
                CASE
                    WHEN (j.place ~ '^\d+$'::text) THEN (j.place)::integer
                    ELSE NULL::integer
                END AS "case",
            j.place,
            j.time_sec,
            NULL::numeric,
            NULL::numeric,
            j.money,
            'USD'::text,
            'placing'::text,
            j.source_url,
            jsonb_build_object('class', j.class_name, 'round', j.round, 'heeler', j.heeler, 'association', j.association) AS jsonb_build_object
           FROM roping_db.jackpot_results j
        UNION ALL
         SELECT (('jackpot:'::text || j.source_id) || ':heel'::text),
            ((lower(j.association) || ':'::text) || j.event_id),
            'team_roping_heeling'::text,
            NULL::text,
            j.heeler,
            NULL::text,
                CASE
                    WHEN (j.place ~ '^\d+$'::text) THEN (j.place)::integer
                    ELSE NULL::integer
                END AS "case",
            j.place,
            j.time_sec,
            NULL::numeric,
            NULL::numeric,
            NULL::numeric AS "numeric",
            'USD'::text,
            'placing'::text,
            j.source_url,
            jsonb_build_object('class', j.class_name, 'round', j.round, 'header', j.header, 'association', j.association, 'team_money', j.money, 'payout_on_header_row', true) AS jsonb_build_object
           FROM roping_db.jackpot_results j) u;


--
-- Name: all_results; Type: VIEW; Schema: equine_db; Owner: -
--

CREATE VIEW equine_db.all_results AS
 SELECT 'equine_db'::text AS origin,
    r.source_row_key,
    COALESCE(e.source_key, ''::text) AS event_key,
    e.name AS event_name,
    (e.start_date)::text AS event_date,
    e.state,
    e.country,
    r.discipline_id,
    r.horse_name_raw,
    r.rider_name_raw,
    r.owner_name_raw,
    r.sire_name_raw,
    r.dam_name_raw,
    r.place,
    r.place_raw,
    r.time_sec,
    r.score,
    r.points,
    r.payout,
    r.currency,
    r.row_type,
    r.source_url,
    r.extra
   FROM (equine_db.results r
     LEFT JOIN equine_db.events e ON ((e.id = r.event_id)))
  WHERE (r.discipline_id <> 'barrel_racing'::text)
UNION ALL
 SELECT 'barrel_db'::text AS origin,
    ((('barrel:'::text || COALESCE(b.source_view, ''::text)) || ':'::text) || COALESCE(b.source_result_id, md5((ROW(b.source_view, b.source_platform, b.source_result_id, b.native_run_id, b.source_event_id, b.source_class_id, b.event_name, b.event_date, b.event_end_date, b.city, b.state, b.country, b.venue, b.class_name, b.discipline, b.sub_discipline, b.event_sub, b.sanctioning, b.sanction_kind, b.standing_year, b.rider_name, b.rider_native_id, b.rider_member_id, b.rider_hometown, b.rider_key, b.horse_name, b.horse_reg_no, b.horse_native_id, b.sire, b.dam, b.dam_sire, b.owner, b.breeder, b.horse_key, b.place, b.time_sec, b.time_raw, b.payout, b.payout_currency, b.class_purse, b.draw_order, b.run_type, b.source_url, b.dup_reason))::text))) AS source_row_key,
    ((('barrel:'::text || COALESCE(b.source_platform, ''::text)) || ':'::text) || COALESCE(b.source_event_id, ''::text)) AS event_key,
    b.event_name,
    b.event_date,
    b.state,
    b.country,
    'barrel_racing'::text AS discipline_id,
    b.horse_name AS horse_name_raw,
    b.rider_name AS rider_name_raw,
    b.owner AS owner_name_raw,
    b.sire AS sire_name_raw,
    b.dam AS dam_name_raw,
    equine_db.try_int(b.place) AS place,
    b.place AS place_raw,
    b.time_sec,
    NULL::numeric AS score,
    NULL::numeric AS points,
    b.payout,
    COALESCE(b.payout_currency, 'USD'::text) AS currency,
    b.run_type AS row_type,
    b.source_url,
    jsonb_strip_nulls(jsonb_build_object('class', b.class_name, 'platform', b.source_platform, 'dup_reason', b.dup_reason, 'sanctioning', b.sanctioning)) AS extra
   FROM barrel_db.results b
UNION ALL
 SELECT 'roping_db'::text AS origin,
    m.source_row_key,
    m.event_key,
    NULL::text AS event_name,
    NULL::text AS event_date,
    NULL::text AS state,
    NULL::text AS country,
    m.discipline_id,
    m.horse_name_raw,
    m.rider_name_raw,
    m.owner_name_raw,
    NULL::text AS sire_name_raw,
    NULL::text AS dam_name_raw,
    m.place,
    m.place_raw,
    m.time_sec,
    m.score,
    m.points,
    m.payout,
    m.currency,
    m.row_type,
    m.source_url,
    m.extra
   FROM roping_db.equine_results_map m;


--
-- Name: VIEW all_results; Type: COMMENT; Schema: equine_db; Owner: -
--

COMMENT ON VIEW equine_db.all_results IS 'Every discipline in one shape: equine_db + barrel_db.results + roping_db.equine_results_map. Barrel rows come only from barrel_db. Read-only, not public.';


--
-- Name: associations; Type: TABLE; Schema: equine_db; Owner: -
--

CREATE TABLE equine_db.associations (
    id bigint NOT NULL,
    slug text NOT NULL,
    name text NOT NULL,
    abbrev text,
    country text,
    website text,
    discipline_ids text[] DEFAULT '{}'::text[] NOT NULL,
    status equine_db.row_status DEFAULT 'official'::equine_db.row_status NOT NULL,
    merged_into bigint,
    created_by uuid,
    reviewed_by uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    lock_level smallint DEFAULT 0 NOT NULL
);
ALTER TABLE ONLY equine_db.associations ALTER COLUMN id SET (pg_attver=68116648184);
ALTER TABLE ONLY equine_db.associations ALTER COLUMN slug SET (pg_attver=68116648184);
ALTER TABLE ONLY equine_db.associations ALTER COLUMN name SET (pg_attver=68116648184);
ALTER TABLE ONLY equine_db.associations ALTER COLUMN abbrev SET (pg_attver=68116648184);
ALTER TABLE ONLY equine_db.associations ALTER COLUMN country SET (pg_attver=68116648184);
ALTER TABLE ONLY equine_db.associations ALTER COLUMN website SET (pg_attver=68116648184);
ALTER TABLE ONLY equine_db.associations ALTER COLUMN discipline_ids SET (pg_attver=68116648184);
ALTER TABLE ONLY equine_db.associations ALTER COLUMN status SET (pg_attver=68116648184);
ALTER TABLE ONLY equine_db.associations ALTER COLUMN merged_into SET (pg_attver=68116648184);
ALTER TABLE ONLY equine_db.associations ALTER COLUMN created_by SET (pg_attver=68116648184);
ALTER TABLE ONLY equine_db.associations ALTER COLUMN reviewed_by SET (pg_attver=68116648184);
ALTER TABLE ONLY equine_db.associations ALTER COLUMN created_at SET (pg_attver=68116648184);
ALTER TABLE ONLY equine_db.associations ALTER COLUMN lock_level SET (pg_attver=73059462008);

ALTER TABLE ONLY equine_db.associations FORCE ROW LEVEL SECURITY;


--
-- Name: associations_id_seq; Type: SEQUENCE; Schema: equine_db; Owner: -
--

ALTER TABLE equine_db.associations ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME equine_db.associations_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: audit_log; Type: TABLE; Schema: equine_db; Owner: -
--

CREATE TABLE equine_db.audit_log (
    id bigint NOT NULL,
    table_name text NOT NULL,
    row_pk text,
    action text NOT NULL,
    old_row jsonb,
    new_row jsonb,
    actor text DEFAULT CURRENT_USER,
    at timestamp with time zone DEFAULT now() NOT NULL
);
ALTER TABLE ONLY equine_db.audit_log ALTER COLUMN id SET (pg_attver=68117318560);
ALTER TABLE ONLY equine_db.audit_log ALTER COLUMN table_name SET (pg_attver=68117318560);
ALTER TABLE ONLY equine_db.audit_log ALTER COLUMN row_pk SET (pg_attver=68117318560);
ALTER TABLE ONLY equine_db.audit_log ALTER COLUMN action SET (pg_attver=68117318560);
ALTER TABLE ONLY equine_db.audit_log ALTER COLUMN old_row SET (pg_attver=68117318560);
ALTER TABLE ONLY equine_db.audit_log ALTER COLUMN new_row SET (pg_attver=68117318560);
ALTER TABLE ONLY equine_db.audit_log ALTER COLUMN actor SET (pg_attver=68117318560);
ALTER TABLE ONLY equine_db.audit_log ALTER COLUMN at SET (pg_attver=68117318560);

ALTER TABLE ONLY equine_db.audit_log FORCE ROW LEVEL SECURITY;


--
-- Name: audit_log_id_seq; Type: SEQUENCE; Schema: equine_db; Owner: -
--

ALTER TABLE equine_db.audit_log ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME equine_db.audit_log_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: class_types; Type: TABLE; Schema: equine_db; Owner: -
--

CREATE TABLE equine_db.class_types (
    id bigint NOT NULL,
    discipline_id text NOT NULL,
    association_id bigint,
    name text NOT NULL,
    level text,
    age_rule text,
    status equine_db.row_status DEFAULT 'official'::equine_db.row_status NOT NULL,
    merged_into bigint,
    created_by uuid,
    reviewed_by uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    lock_level smallint DEFAULT 0 NOT NULL
);
ALTER TABLE ONLY equine_db.class_types ALTER COLUMN id SET (pg_attver=68116688768);
ALTER TABLE ONLY equine_db.class_types ALTER COLUMN discipline_id SET (pg_attver=68116688768);
ALTER TABLE ONLY equine_db.class_types ALTER COLUMN association_id SET (pg_attver=68116688768);
ALTER TABLE ONLY equine_db.class_types ALTER COLUMN name SET (pg_attver=68116688768);
ALTER TABLE ONLY equine_db.class_types ALTER COLUMN level SET (pg_attver=68116688768);
ALTER TABLE ONLY equine_db.class_types ALTER COLUMN age_rule SET (pg_attver=68116688768);
ALTER TABLE ONLY equine_db.class_types ALTER COLUMN status SET (pg_attver=68116688768);
ALTER TABLE ONLY equine_db.class_types ALTER COLUMN merged_into SET (pg_attver=68116688768);
ALTER TABLE ONLY equine_db.class_types ALTER COLUMN created_by SET (pg_attver=68116688768);
ALTER TABLE ONLY equine_db.class_types ALTER COLUMN reviewed_by SET (pg_attver=68116688768);
ALTER TABLE ONLY equine_db.class_types ALTER COLUMN created_at SET (pg_attver=68116688768);
ALTER TABLE ONLY equine_db.class_types ALTER COLUMN lock_level SET (pg_attver=73059465400);

ALTER TABLE ONLY equine_db.class_types FORCE ROW LEVEL SECURITY;


--
-- Name: class_types_id_seq; Type: SEQUENCE; Schema: equine_db; Owner: -
--

ALTER TABLE equine_db.class_types ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME equine_db.class_types_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: contribution_votes; Type: TABLE; Schema: equine_db; Owner: -
--

CREATE TABLE equine_db.contribution_votes (
    id bigint NOT NULL,
    contribution_id bigint NOT NULL,
    voter uuid NOT NULL,
    vote text NOT NULL,
    note text,
    weight numeric(6,3) DEFAULT 1 NOT NULL,
    recused boolean DEFAULT false NOT NULL,
    recusal_reason text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT contribution_votes_vote_check CHECK ((vote = ANY (ARRAY['agree'::text, 'disagree'::text, 'cant_tell'::text])))
);
ALTER TABLE ONLY equine_db.contribution_votes ALTER COLUMN id SET (pg_attver=73059498232);
ALTER TABLE ONLY equine_db.contribution_votes ALTER COLUMN contribution_id SET (pg_attver=73059498232);
ALTER TABLE ONLY equine_db.contribution_votes ALTER COLUMN voter SET (pg_attver=73059498232);
ALTER TABLE ONLY equine_db.contribution_votes ALTER COLUMN vote SET (pg_attver=73059498232);
ALTER TABLE ONLY equine_db.contribution_votes ALTER COLUMN note SET (pg_attver=73059498232);
ALTER TABLE ONLY equine_db.contribution_votes ALTER COLUMN weight SET (pg_attver=73059498232);
ALTER TABLE ONLY equine_db.contribution_votes ALTER COLUMN recused SET (pg_attver=73059498232);
ALTER TABLE ONLY equine_db.contribution_votes ALTER COLUMN recusal_reason SET (pg_attver=73059498232);
ALTER TABLE ONLY equine_db.contribution_votes ALTER COLUMN created_at SET (pg_attver=73059498232);

ALTER TABLE ONLY equine_db.contribution_votes FORCE ROW LEVEL SECURITY;


--
-- Name: contribution_votes_id_seq; Type: SEQUENCE; Schema: equine_db; Owner: -
--

ALTER TABLE equine_db.contribution_votes ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME equine_db.contribution_votes_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: contributions; Type: TABLE; Schema: equine_db; Owner: -
--

CREATE TABLE equine_db.contributions (
    id bigint NOT NULL,
    entity text NOT NULL,
    target_id text,
    proposed jsonb NOT NULL,
    submitted_by uuid NOT NULL,
    status text DEFAULT 'pending'::text NOT NULL,
    reviewer uuid,
    review_note text,
    reviewed_at timestamp with time zone,
    appeal_note text,
    appealed_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    field text,
    kind text DEFAULT 'add'::text NOT NULL,
    deadline timestamp with time zone,
    source_url text,
    evidence_ids bigint[] DEFAULT '{}'::bigint[] NOT NULL,
    CONSTRAINT contributions_kind_check CHECK ((kind = ANY (ARRAY['add'::text, 'fix'::text, 'appeal'::text, 'data_test'::text])))
);
ALTER TABLE ONLY equine_db.contributions ALTER COLUMN id SET (pg_attver=68117289000);
ALTER TABLE ONLY equine_db.contributions ALTER COLUMN entity SET (pg_attver=68117289000);
ALTER TABLE ONLY equine_db.contributions ALTER COLUMN target_id SET (pg_attver=68117289000);
ALTER TABLE ONLY equine_db.contributions ALTER COLUMN proposed SET (pg_attver=68117289000);
ALTER TABLE ONLY equine_db.contributions ALTER COLUMN submitted_by SET (pg_attver=68117289000);
ALTER TABLE ONLY equine_db.contributions ALTER COLUMN status SET (pg_attver=68117289000);
ALTER TABLE ONLY equine_db.contributions ALTER COLUMN reviewer SET (pg_attver=68117289000);
ALTER TABLE ONLY equine_db.contributions ALTER COLUMN review_note SET (pg_attver=68117289000);
ALTER TABLE ONLY equine_db.contributions ALTER COLUMN reviewed_at SET (pg_attver=68117289000);
ALTER TABLE ONLY equine_db.contributions ALTER COLUMN appeal_note SET (pg_attver=68117289000);
ALTER TABLE ONLY equine_db.contributions ALTER COLUMN appealed_at SET (pg_attver=68117289000);
ALTER TABLE ONLY equine_db.contributions ALTER COLUMN created_at SET (pg_attver=68117289000);
ALTER TABLE ONLY equine_db.contributions ALTER COLUMN field SET (pg_attver=73059479928);
ALTER TABLE ONLY equine_db.contributions ALTER COLUMN kind SET (pg_attver=73059481120);
ALTER TABLE ONLY equine_db.contributions ALTER COLUMN deadline SET (pg_attver=73059483264);
ALTER TABLE ONLY equine_db.contributions ALTER COLUMN source_url SET (pg_attver=73059484032);
ALTER TABLE ONLY equine_db.contributions ALTER COLUMN evidence_ids SET (pg_attver=73059484776);

ALTER TABLE ONLY equine_db.contributions FORCE ROW LEVEL SECURITY;


--
-- Name: contributions_id_seq; Type: SEQUENCE; Schema: equine_db; Owner: -
--

ALTER TABLE equine_db.contributions ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME equine_db.contributions_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: contributor_reputation; Type: TABLE; Schema: equine_db; Owner: -
--

CREATE TABLE equine_db.contributor_reputation (
    user_id uuid NOT NULL,
    accepted integer DEFAULT 0 NOT NULL,
    rejected integer DEFAULT 0 NOT NULL,
    baseless_appeals integer DEFAULT 0 NOT NULL,
    rights_level smallint DEFAULT 1 NOT NULL,
    suspended_until timestamp with time zone,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);
ALTER TABLE ONLY equine_db.contributor_reputation ALTER COLUMN user_id SET (pg_attver=73059537240);
ALTER TABLE ONLY equine_db.contributor_reputation ALTER COLUMN accepted SET (pg_attver=73059537240);
ALTER TABLE ONLY equine_db.contributor_reputation ALTER COLUMN rejected SET (pg_attver=73059537240);
ALTER TABLE ONLY equine_db.contributor_reputation ALTER COLUMN baseless_appeals SET (pg_attver=73059537240);
ALTER TABLE ONLY equine_db.contributor_reputation ALTER COLUMN rights_level SET (pg_attver=73059537240);
ALTER TABLE ONLY equine_db.contributor_reputation ALTER COLUMN suspended_until SET (pg_attver=73059537240);
ALTER TABLE ONLY equine_db.contributor_reputation ALTER COLUMN updated_at SET (pg_attver=73059537240);

ALTER TABLE ONLY equine_db.contributor_reputation FORCE ROW LEVEL SECURITY;


--
-- Name: disciplines; Type: TABLE; Schema: equine_db; Owner: -
--

CREATE TABLE equine_db.disciplines (
    id text NOT NULL,
    name text NOT NULL,
    parent_id text,
    family text NOT NULL,
    scoring text NOT NULL,
    status equine_db.row_status DEFAULT 'official'::equine_db.row_status NOT NULL,
    merged_into text,
    created_by uuid,
    reviewed_by uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    lock_level smallint DEFAULT 0 NOT NULL
);
ALTER TABLE ONLY equine_db.disciplines ALTER COLUMN id SET (pg_attver=68116584568);
ALTER TABLE ONLY equine_db.disciplines ALTER COLUMN name SET (pg_attver=68116584568);
ALTER TABLE ONLY equine_db.disciplines ALTER COLUMN parent_id SET (pg_attver=68116584568);
ALTER TABLE ONLY equine_db.disciplines ALTER COLUMN family SET (pg_attver=68116584568);
ALTER TABLE ONLY equine_db.disciplines ALTER COLUMN scoring SET (pg_attver=68116584568);
ALTER TABLE ONLY equine_db.disciplines ALTER COLUMN status SET (pg_attver=68116584568);
ALTER TABLE ONLY equine_db.disciplines ALTER COLUMN merged_into SET (pg_attver=68116584568);
ALTER TABLE ONLY equine_db.disciplines ALTER COLUMN created_by SET (pg_attver=68116584568);
ALTER TABLE ONLY equine_db.disciplines ALTER COLUMN reviewed_by SET (pg_attver=68116584568);
ALTER TABLE ONLY equine_db.disciplines ALTER COLUMN created_at SET (pg_attver=68116584568);
ALTER TABLE ONLY equine_db.disciplines ALTER COLUMN lock_level SET (pg_attver=73059457112);

ALTER TABLE ONLY equine_db.disciplines FORCE ROW LEVEL SECURITY;


--
-- Name: event_classes; Type: TABLE; Schema: equine_db; Owner: -
--

CREATE TABLE equine_db.event_classes (
    id bigint NOT NULL,
    event_id bigint NOT NULL,
    class_type_id bigint,
    discipline_id text,
    class_name_raw text,
    division text,
    go_round text,
    entries integer,
    added_money numeric(14,2),
    total_paid numeric(14,2),
    extra jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);
ALTER TABLE ONLY equine_db.event_classes ALTER COLUMN id SET (pg_attver=68116916624);
ALTER TABLE ONLY equine_db.event_classes ALTER COLUMN event_id SET (pg_attver=68116916624);
ALTER TABLE ONLY equine_db.event_classes ALTER COLUMN class_type_id SET (pg_attver=68116916624);
ALTER TABLE ONLY equine_db.event_classes ALTER COLUMN discipline_id SET (pg_attver=68116916624);
ALTER TABLE ONLY equine_db.event_classes ALTER COLUMN class_name_raw SET (pg_attver=68116916624);
ALTER TABLE ONLY equine_db.event_classes ALTER COLUMN division SET (pg_attver=68116916624);
ALTER TABLE ONLY equine_db.event_classes ALTER COLUMN go_round SET (pg_attver=68116916624);
ALTER TABLE ONLY equine_db.event_classes ALTER COLUMN entries SET (pg_attver=68116916624);
ALTER TABLE ONLY equine_db.event_classes ALTER COLUMN added_money SET (pg_attver=68116916624);
ALTER TABLE ONLY equine_db.event_classes ALTER COLUMN total_paid SET (pg_attver=68116916624);
ALTER TABLE ONLY equine_db.event_classes ALTER COLUMN extra SET (pg_attver=68116916624);
ALTER TABLE ONLY equine_db.event_classes ALTER COLUMN created_at SET (pg_attver=68116916624);

ALTER TABLE ONLY equine_db.event_classes FORCE ROW LEVEL SECURITY;


--
-- Name: event_classes_id_seq; Type: SEQUENCE; Schema: equine_db; Owner: -
--

ALTER TABLE equine_db.event_classes ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME equine_db.event_classes_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: events_id_seq; Type: SEQUENCE; Schema: equine_db; Owner: -
--

ALTER TABLE equine_db.events ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME equine_db.events_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: evidence; Type: TABLE; Schema: equine_db; Owner: -
--

CREATE TABLE equine_db.evidence (
    id bigint NOT NULL,
    file_path text NOT NULL,
    sha256 text NOT NULL,
    redacted boolean DEFAULT false NOT NULL,
    extracted_text text,
    uploader uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);
ALTER TABLE ONLY equine_db.evidence ALTER COLUMN id SET (pg_attver=72989243152);
ALTER TABLE ONLY equine_db.evidence ALTER COLUMN file_path SET (pg_attver=72989243152);
ALTER TABLE ONLY equine_db.evidence ALTER COLUMN sha256 SET (pg_attver=72989243152);
ALTER TABLE ONLY equine_db.evidence ALTER COLUMN redacted SET (pg_attver=72989243152);
ALTER TABLE ONLY equine_db.evidence ALTER COLUMN extracted_text SET (pg_attver=72989243152);
ALTER TABLE ONLY equine_db.evidence ALTER COLUMN uploader SET (pg_attver=72989243152);
ALTER TABLE ONLY equine_db.evidence ALTER COLUMN created_at SET (pg_attver=72989243152);

ALTER TABLE ONLY equine_db.evidence FORCE ROW LEVEL SECURITY;


--
-- Name: evidence_id_seq; Type: SEQUENCE; Schema: equine_db; Owner: -
--

ALTER TABLE equine_db.evidence ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME equine_db.evidence_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: field_defs; Type: TABLE; Schema: equine_db; Owner: -
--

CREATE TABLE equine_db.field_defs (
    id bigint NOT NULL,
    entity text NOT NULL,
    discipline_id text,
    key text NOT NULL,
    label text NOT NULL,
    data_type text NOT NULL,
    choices text[],
    status equine_db.row_status DEFAULT 'community_pending'::equine_db.row_status NOT NULL,
    created_by uuid,
    reviewed_by uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    lock_level smallint DEFAULT 0 NOT NULL
);
ALTER TABLE ONLY equine_db.field_defs ALTER COLUMN id SET (pg_attver=68116786592);
ALTER TABLE ONLY equine_db.field_defs ALTER COLUMN entity SET (pg_attver=68116786592);
ALTER TABLE ONLY equine_db.field_defs ALTER COLUMN discipline_id SET (pg_attver=68116786592);
ALTER TABLE ONLY equine_db.field_defs ALTER COLUMN key SET (pg_attver=68116786592);
ALTER TABLE ONLY equine_db.field_defs ALTER COLUMN label SET (pg_attver=68116786592);
ALTER TABLE ONLY equine_db.field_defs ALTER COLUMN data_type SET (pg_attver=68116786592);
ALTER TABLE ONLY equine_db.field_defs ALTER COLUMN choices SET (pg_attver=68116786592);
ALTER TABLE ONLY equine_db.field_defs ALTER COLUMN status SET (pg_attver=68116786592);
ALTER TABLE ONLY equine_db.field_defs ALTER COLUMN created_by SET (pg_attver=68116786592);
ALTER TABLE ONLY equine_db.field_defs ALTER COLUMN reviewed_by SET (pg_attver=68116786592);
ALTER TABLE ONLY equine_db.field_defs ALTER COLUMN created_at SET (pg_attver=68116786592);
ALTER TABLE ONLY equine_db.field_defs ALTER COLUMN lock_level SET (pg_attver=73059470064);

ALTER TABLE ONLY equine_db.field_defs FORCE ROW LEVEL SECURITY;


--
-- Name: field_defs_id_seq; Type: SEQUENCE; Schema: equine_db; Owner: -
--

ALTER TABLE equine_db.field_defs ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME equine_db.field_defs_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: horse_names; Type: TABLE; Schema: equine_db; Owner: -
--

CREATE TABLE equine_db.horse_names (
    horse_id bigint NOT NULL,
    name text NOT NULL,
    valid_from date,
    valid_to date,
    source_id bigint,
    trust_level smallint,
    evidence_ids bigint[] DEFAULT '{}'::bigint[] NOT NULL,
    lock_level smallint DEFAULT 0 NOT NULL,
    CONSTRAINT horse_names_trust_level_check CHECK (((trust_level >= 1) AND (trust_level <= 5)))
);
ALTER TABLE ONLY equine_db.horse_names ALTER COLUMN horse_id SET (pg_attver=68117014328);
ALTER TABLE ONLY equine_db.horse_names ALTER COLUMN name SET (pg_attver=68117014328);
ALTER TABLE ONLY equine_db.horse_names ALTER COLUMN valid_from SET (pg_attver=68117014328);
ALTER TABLE ONLY equine_db.horse_names ALTER COLUMN valid_to SET (pg_attver=68117014328);
ALTER TABLE ONLY equine_db.horse_names ALTER COLUMN source_id SET (pg_attver=68117014328);
ALTER TABLE ONLY equine_db.horse_names ALTER COLUMN trust_level SET (pg_attver=73059387760);
ALTER TABLE ONLY equine_db.horse_names ALTER COLUMN evidence_ids SET (pg_attver=73059390912);
ALTER TABLE ONLY equine_db.horse_names ALTER COLUMN lock_level SET (pg_attver=73059393880);

ALTER TABLE ONLY equine_db.horse_names FORCE ROW LEVEL SECURITY;


--
-- Name: horses; Type: TABLE; Schema: equine_db; Owner: -
--

CREATE TABLE equine_db.horses (
    id bigint NOT NULL,
    name text NOT NULL,
    name_norm text NOT NULL,
    breed text,
    registry text,
    reg_no text,
    sex text,
    foal_year integer,
    color text,
    sire_id bigint,
    dam_id bigint,
    sire_name text,
    dam_name text,
    dam_sire_name text,
    allbreed_ref text,
    barrel_db_horse_id bigint,
    status equine_db.row_status DEFAULT 'official'::equine_db.row_status NOT NULL,
    merged_into bigint,
    extra jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_by uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    barrel_db_horse_key text,
    trust_level smallint,
    evidence_ids bigint[] DEFAULT '{}'::bigint[] NOT NULL,
    lock_level smallint DEFAULT 0 NOT NULL,
    CONSTRAINT horses_trust_level_check CHECK (((trust_level >= 1) AND (trust_level <= 5)))
);
ALTER TABLE ONLY equine_db.horses ALTER COLUMN id SET (pg_attver=68116960712);
ALTER TABLE ONLY equine_db.horses ALTER COLUMN name SET (pg_attver=68116960712);
ALTER TABLE ONLY equine_db.horses ALTER COLUMN name_norm SET (pg_attver=68116960712);
ALTER TABLE ONLY equine_db.horses ALTER COLUMN breed SET (pg_attver=68116960712);
ALTER TABLE ONLY equine_db.horses ALTER COLUMN registry SET (pg_attver=68116960712);
ALTER TABLE ONLY equine_db.horses ALTER COLUMN reg_no SET (pg_attver=68116960712);
ALTER TABLE ONLY equine_db.horses ALTER COLUMN sex SET (pg_attver=68116960712);
ALTER TABLE ONLY equine_db.horses ALTER COLUMN foal_year SET (pg_attver=68116960712);
ALTER TABLE ONLY equine_db.horses ALTER COLUMN color SET (pg_attver=68116960712);
ALTER TABLE ONLY equine_db.horses ALTER COLUMN sire_id SET (pg_attver=68116960712);
ALTER TABLE ONLY equine_db.horses ALTER COLUMN dam_id SET (pg_attver=68116960712);
ALTER TABLE ONLY equine_db.horses ALTER COLUMN sire_name SET (pg_attver=68116960712);
ALTER TABLE ONLY equine_db.horses ALTER COLUMN dam_name SET (pg_attver=68116960712);
ALTER TABLE ONLY equine_db.horses ALTER COLUMN dam_sire_name SET (pg_attver=68116960712);
ALTER TABLE ONLY equine_db.horses ALTER COLUMN allbreed_ref SET (pg_attver=68116960712);
ALTER TABLE ONLY equine_db.horses ALTER COLUMN barrel_db_horse_id SET (pg_attver=68116960712);
ALTER TABLE ONLY equine_db.horses ALTER COLUMN status SET (pg_attver=68116960712);
ALTER TABLE ONLY equine_db.horses ALTER COLUMN merged_into SET (pg_attver=68116960712);
ALTER TABLE ONLY equine_db.horses ALTER COLUMN extra SET (pg_attver=68116960712);
ALTER TABLE ONLY equine_db.horses ALTER COLUMN created_by SET (pg_attver=68116960712);
ALTER TABLE ONLY equine_db.horses ALTER COLUMN created_at SET (pg_attver=68116960712);
ALTER TABLE ONLY equine_db.horses ALTER COLUMN barrel_db_horse_key SET (pg_attver=71363325464);
ALTER TABLE ONLY equine_db.horses ALTER COLUMN trust_level SET (pg_attver=73059307000);
ALTER TABLE ONLY equine_db.horses ALTER COLUMN evidence_ids SET (pg_attver=73059382280);
ALTER TABLE ONLY equine_db.horses ALTER COLUMN lock_level SET (pg_attver=73059384456);

ALTER TABLE ONLY equine_db.horses FORCE ROW LEVEL SECURITY;


--
-- Name: horses_id_seq; Type: SEQUENCE; Schema: equine_db; Owner: -
--

ALTER TABLE equine_db.horses ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME equine_db.horses_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: people; Type: TABLE; Schema: equine_db; Owner: -
--

CREATE TABLE equine_db.people (
    id bigint NOT NULL,
    display_name text NOT NULL,
    name_norm text NOT NULL,
    kind text DEFAULT 'person'::text NOT NULL,
    state text,
    country text,
    barrel_db_rider_id bigint,
    status equine_db.row_status DEFAULT 'official'::equine_db.row_status NOT NULL,
    merged_into bigint,
    created_by uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    lock_level smallint DEFAULT 0 NOT NULL
);
ALTER TABLE ONLY equine_db.people ALTER COLUMN id SET (pg_attver=68117057432);
ALTER TABLE ONLY equine_db.people ALTER COLUMN display_name SET (pg_attver=68117057432);
ALTER TABLE ONLY equine_db.people ALTER COLUMN name_norm SET (pg_attver=68117057432);
ALTER TABLE ONLY equine_db.people ALTER COLUMN kind SET (pg_attver=68117057432);
ALTER TABLE ONLY equine_db.people ALTER COLUMN state SET (pg_attver=68117057432);
ALTER TABLE ONLY equine_db.people ALTER COLUMN country SET (pg_attver=68117057432);
ALTER TABLE ONLY equine_db.people ALTER COLUMN barrel_db_rider_id SET (pg_attver=68117057432);
ALTER TABLE ONLY equine_db.people ALTER COLUMN status SET (pg_attver=68117057432);
ALTER TABLE ONLY equine_db.people ALTER COLUMN merged_into SET (pg_attver=68117057432);
ALTER TABLE ONLY equine_db.people ALTER COLUMN created_by SET (pg_attver=68117057432);
ALTER TABLE ONLY equine_db.people ALTER COLUMN created_at SET (pg_attver=68117057432);
ALTER TABLE ONLY equine_db.people ALTER COLUMN lock_level SET (pg_attver=73059472384);

ALTER TABLE ONLY equine_db.people FORCE ROW LEVEL SECURITY;


--
-- Name: people_id_seq; Type: SEQUENCE; Schema: equine_db; Owner: -
--

ALTER TABLE equine_db.people ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME equine_db.people_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: program_horses; Type: TABLE; Schema: equine_db; Owner: -
--

CREATE TABLE equine_db.program_horses (
    id bigint NOT NULL,
    program_id bigint NOT NULL,
    horse_id bigint,
    horse_name_raw text,
    role text NOT NULL,
    year integer,
    amount numeric(14,2),
    source_id bigint,
    extra jsonb DEFAULT '{}'::jsonb NOT NULL,
    trust_level smallint,
    evidence_ids bigint[] DEFAULT '{}'::bigint[] NOT NULL,
    lock_level smallint DEFAULT 0 NOT NULL,
    CONSTRAINT program_horses_trust_level_check CHECK (((trust_level >= 1) AND (trust_level <= 5)))
);
ALTER TABLE ONLY equine_db.program_horses ALTER COLUMN id SET (pg_attver=68117198640);
ALTER TABLE ONLY equine_db.program_horses ALTER COLUMN program_id SET (pg_attver=68117198640);
ALTER TABLE ONLY equine_db.program_horses ALTER COLUMN horse_id SET (pg_attver=68117198640);
ALTER TABLE ONLY equine_db.program_horses ALTER COLUMN horse_name_raw SET (pg_attver=68117198640);
ALTER TABLE ONLY equine_db.program_horses ALTER COLUMN role SET (pg_attver=68117198640);
ALTER TABLE ONLY equine_db.program_horses ALTER COLUMN year SET (pg_attver=68117198640);
ALTER TABLE ONLY equine_db.program_horses ALTER COLUMN amount SET (pg_attver=68117198640);
ALTER TABLE ONLY equine_db.program_horses ALTER COLUMN source_id SET (pg_attver=68117198640);
ALTER TABLE ONLY equine_db.program_horses ALTER COLUMN extra SET (pg_attver=68117198640);
ALTER TABLE ONLY equine_db.program_horses ALTER COLUMN trust_level SET (pg_attver=73059438216);
ALTER TABLE ONLY equine_db.program_horses ALTER COLUMN evidence_ids SET (pg_attver=73059441376);
ALTER TABLE ONLY equine_db.program_horses ALTER COLUMN lock_level SET (pg_attver=73059443576);

ALTER TABLE ONLY equine_db.program_horses FORCE ROW LEVEL SECURITY;


--
-- Name: program_horses_id_seq; Type: SEQUENCE; Schema: equine_db; Owner: -
--

ALTER TABLE equine_db.program_horses ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME equine_db.program_horses_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: programs; Type: TABLE; Schema: equine_db; Owner: -
--

CREATE TABLE equine_db.programs (
    id bigint NOT NULL,
    slug text NOT NULL,
    name text NOT NULL,
    kind text NOT NULL,
    discipline_ids text[] DEFAULT '{}'::text[] NOT NULL,
    association_id bigint,
    website text,
    status equine_db.row_status DEFAULT 'official'::equine_db.row_status NOT NULL,
    merged_into bigint,
    created_by uuid,
    reviewed_by uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    lock_level smallint DEFAULT 0 NOT NULL
);
ALTER TABLE ONLY equine_db.programs ALTER COLUMN id SET (pg_attver=68116738280);
ALTER TABLE ONLY equine_db.programs ALTER COLUMN slug SET (pg_attver=68116738280);
ALTER TABLE ONLY equine_db.programs ALTER COLUMN name SET (pg_attver=68116738280);
ALTER TABLE ONLY equine_db.programs ALTER COLUMN kind SET (pg_attver=68116738280);
ALTER TABLE ONLY equine_db.programs ALTER COLUMN discipline_ids SET (pg_attver=68116738280);
ALTER TABLE ONLY equine_db.programs ALTER COLUMN association_id SET (pg_attver=68116738280);
ALTER TABLE ONLY equine_db.programs ALTER COLUMN website SET (pg_attver=68116738280);
ALTER TABLE ONLY equine_db.programs ALTER COLUMN status SET (pg_attver=68116738280);
ALTER TABLE ONLY equine_db.programs ALTER COLUMN merged_into SET (pg_attver=68116738280);
ALTER TABLE ONLY equine_db.programs ALTER COLUMN created_by SET (pg_attver=68116738280);
ALTER TABLE ONLY equine_db.programs ALTER COLUMN reviewed_by SET (pg_attver=68116738280);
ALTER TABLE ONLY equine_db.programs ALTER COLUMN created_at SET (pg_attver=68116738280);
ALTER TABLE ONLY equine_db.programs ALTER COLUMN lock_level SET (pg_attver=73059467744);

ALTER TABLE ONLY equine_db.programs FORCE ROW LEVEL SECURITY;


--
-- Name: programs_id_seq; Type: SEQUENCE; Schema: equine_db; Owner: -
--

ALTER TABLE equine_db.programs ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME equine_db.programs_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: results_id_seq; Type: SEQUENCE; Schema: equine_db; Owner: -
--

ALTER TABLE equine_db.results ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME equine_db.results_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: results_payouts; Type: VIEW; Schema: equine_db; Owner: -
--

CREATE VIEW equine_db.results_payouts AS
 SELECT id,
    source_row_key,
    event_id,
    event_class_id,
    discipline_id,
    horse_id,
    rider_id,
    owner_id,
    breeder_id,
    trainer_id,
    horse_name_raw,
    rider_name_raw,
    owner_name_raw,
    sire_name_raw,
    dam_name_raw,
    place,
    place_raw,
    time_sec,
    score,
    points,
    payout,
    currency,
    row_type,
    source_id,
    source_url,
    status,
    extra,
    created_by,
    created_at,
    trust_level,
    evidence_ids,
    lock_level
   FROM equine_db.results
  WHERE (COALESCE(row_type, ''::text) <> 'standings'::text);


--
-- Name: VIEW results_payouts; Type: COMMENT; Schema: equine_db; Owner: -
--

COMMENT ON VIEW equine_db.results_payouts IS 'Results without standings/season-total rows; use this for any money sums.';


--
-- Name: sales; Type: TABLE; Schema: equine_db; Owner: -
--

CREATE TABLE equine_db.sales (
    id bigint NOT NULL,
    source_row_key text NOT NULL,
    program_id bigint,
    sale_date date,
    hip text,
    horse_id bigint,
    horse_name_raw text,
    consignor_name text,
    buyer_name text,
    price numeric(14,2),
    currency text DEFAULT 'USD'::text,
    rna boolean,
    source_id bigint,
    extra jsonb DEFAULT '{}'::jsonb NOT NULL,
    trust_level smallint,
    evidence_ids bigint[] DEFAULT '{}'::bigint[] NOT NULL,
    lock_level smallint DEFAULT 0 NOT NULL,
    CONSTRAINT sales_trust_level_check CHECK (((trust_level >= 1) AND (trust_level <= 5)))
);
ALTER TABLE ONLY equine_db.sales ALTER COLUMN id SET (pg_attver=68117240504);
ALTER TABLE ONLY equine_db.sales ALTER COLUMN source_row_key SET (pg_attver=68117240504);
ALTER TABLE ONLY equine_db.sales ALTER COLUMN program_id SET (pg_attver=68117240504);
ALTER TABLE ONLY equine_db.sales ALTER COLUMN sale_date SET (pg_attver=68117240504);
ALTER TABLE ONLY equine_db.sales ALTER COLUMN hip SET (pg_attver=68117240504);
ALTER TABLE ONLY equine_db.sales ALTER COLUMN horse_id SET (pg_attver=68117240504);
ALTER TABLE ONLY equine_db.sales ALTER COLUMN horse_name_raw SET (pg_attver=68117240504);
ALTER TABLE ONLY equine_db.sales ALTER COLUMN consignor_name SET (pg_attver=68117240504);
ALTER TABLE ONLY equine_db.sales ALTER COLUMN buyer_name SET (pg_attver=68117240504);
ALTER TABLE ONLY equine_db.sales ALTER COLUMN price SET (pg_attver=68117240504);
ALTER TABLE ONLY equine_db.sales ALTER COLUMN currency SET (pg_attver=68117240504);
ALTER TABLE ONLY equine_db.sales ALTER COLUMN rna SET (pg_attver=68117240504);
ALTER TABLE ONLY equine_db.sales ALTER COLUMN source_id SET (pg_attver=68117240504);
ALTER TABLE ONLY equine_db.sales ALTER COLUMN extra SET (pg_attver=68117240504);
ALTER TABLE ONLY equine_db.sales ALTER COLUMN trust_level SET (pg_attver=73059447968);
ALTER TABLE ONLY equine_db.sales ALTER COLUMN evidence_ids SET (pg_attver=73059451520);
ALTER TABLE ONLY equine_db.sales ALTER COLUMN lock_level SET (pg_attver=73059454136);

ALTER TABLE ONLY equine_db.sales FORCE ROW LEVEL SECURITY;


--
-- Name: sales_id_seq; Type: SEQUENCE; Schema: equine_db; Owner: -
--

ALTER TABLE equine_db.sales ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME equine_db.sales_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: sources; Type: TABLE; Schema: equine_db; Owner: -
--

CREATE TABLE equine_db.sources (
    id bigint NOT NULL,
    slug text NOT NULL,
    name text NOT NULL,
    url text,
    pull_allowed boolean DEFAULT false NOT NULL,
    terms_note text,
    last_pulled timestamp with time zone
);
ALTER TABLE ONLY equine_db.sources ALTER COLUMN id SET (pg_attver=68116828416);
ALTER TABLE ONLY equine_db.sources ALTER COLUMN slug SET (pg_attver=68116828416);
ALTER TABLE ONLY equine_db.sources ALTER COLUMN name SET (pg_attver=68116828416);
ALTER TABLE ONLY equine_db.sources ALTER COLUMN url SET (pg_attver=68116828416);
ALTER TABLE ONLY equine_db.sources ALTER COLUMN pull_allowed SET (pg_attver=68116828416);
ALTER TABLE ONLY equine_db.sources ALTER COLUMN terms_note SET (pg_attver=68116828416);
ALTER TABLE ONLY equine_db.sources ALTER COLUMN last_pulled SET (pg_attver=68116828416);

ALTER TABLE ONLY equine_db.sources FORCE ROW LEVEL SECURITY;


--
-- Name: sources_id_seq; Type: SEQUENCE; Schema: equine_db; Owner: -
--

ALTER TABLE equine_db.sources ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME equine_db.sources_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: track_stats; Type: TABLE; Schema: equine_db; Owner: -
--

CREATE TABLE equine_db.track_stats (
    id bigint NOT NULL,
    year integer,
    track text,
    state text,
    metric text,
    value numeric,
    value_raw text,
    event_date date,
    source_id bigint,
    source_url text,
    extra jsonb DEFAULT '{}'::jsonb,
    created_at timestamp with time zone DEFAULT now()
);
ALTER TABLE ONLY equine_db.track_stats ALTER COLUMN id SET (pg_attver=76051273344);
ALTER TABLE ONLY equine_db.track_stats ALTER COLUMN year SET (pg_attver=76051273344);
ALTER TABLE ONLY equine_db.track_stats ALTER COLUMN track SET (pg_attver=76051273344);
ALTER TABLE ONLY equine_db.track_stats ALTER COLUMN state SET (pg_attver=76051273344);
ALTER TABLE ONLY equine_db.track_stats ALTER COLUMN metric SET (pg_attver=76051273344);
ALTER TABLE ONLY equine_db.track_stats ALTER COLUMN value SET (pg_attver=76051273344);
ALTER TABLE ONLY equine_db.track_stats ALTER COLUMN value_raw SET (pg_attver=76051273344);
ALTER TABLE ONLY equine_db.track_stats ALTER COLUMN event_date SET (pg_attver=76051273344);
ALTER TABLE ONLY equine_db.track_stats ALTER COLUMN source_id SET (pg_attver=76051273344);
ALTER TABLE ONLY equine_db.track_stats ALTER COLUMN source_url SET (pg_attver=76051273344);
ALTER TABLE ONLY equine_db.track_stats ALTER COLUMN extra SET (pg_attver=76051273344);
ALTER TABLE ONLY equine_db.track_stats ALTER COLUMN created_at SET (pg_attver=76051273344);

ALTER TABLE ONLY equine_db.track_stats FORCE ROW LEVEL SECURITY;


--
-- Name: track_stats_id_seq; Type: SEQUENCE; Schema: equine_db; Owner: -
--

CREATE SEQUENCE equine_db.track_stats_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: track_stats_id_seq; Type: SEQUENCE OWNED BY; Schema: equine_db; Owner: -
--

ALTER SEQUENCE equine_db.track_stats_id_seq OWNED BY equine_db.track_stats.id;


--
-- Name: access; Type: TABLE; Schema: horsegpt_read; Owner: -
--

CREATE TABLE horsegpt_read.access (
    key_hash text NOT NULL,
    note text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    can_admin boolean DEFAULT false NOT NULL
);
ALTER TABLE ONLY horsegpt_read.access ALTER COLUMN key_hash SET (pg_attver=65481498552);
ALTER TABLE ONLY horsegpt_read.access ALTER COLUMN note SET (pg_attver=65481498552);
ALTER TABLE ONLY horsegpt_read.access ALTER COLUMN created_at SET (pg_attver=65481498552);
ALTER TABLE ONLY horsegpt_read.access ALTER COLUMN can_admin SET (pg_attver=77205513616);

ALTER TABLE ONLY horsegpt_read.access FORCE ROW LEVEL SECURITY;


--
-- Name: barrel_events; Type: TABLE; Schema: horsegpt_read; Owner: -
--

CREATE TABLE horsegpt_read.barrel_events (
    event_ref text NOT NULL,
    name text,
    start_date date,
    city text,
    state text,
    platform text,
    results bigint,
    money numeric,
    source_url text
);
ALTER TABLE ONLY horsegpt_read.barrel_events ALTER COLUMN event_ref SET (pg_attver=73686099080);
ALTER TABLE ONLY horsegpt_read.barrel_events ALTER COLUMN name SET (pg_attver=73686099080);
ALTER TABLE ONLY horsegpt_read.barrel_events ALTER COLUMN start_date SET (pg_attver=73686099080);
ALTER TABLE ONLY horsegpt_read.barrel_events ALTER COLUMN city SET (pg_attver=73686099080);
ALTER TABLE ONLY horsegpt_read.barrel_events ALTER COLUMN state SET (pg_attver=73686099080);
ALTER TABLE ONLY horsegpt_read.barrel_events ALTER COLUMN platform SET (pg_attver=73686099080);
ALTER TABLE ONLY horsegpt_read.barrel_events ALTER COLUMN results SET (pg_attver=73686099080);
ALTER TABLE ONLY horsegpt_read.barrel_events ALTER COLUMN money SET (pg_attver=73686099080);
ALTER TABLE ONLY horsegpt_read.barrel_events ALTER COLUMN source_url SET (pg_attver=73686099080);


--
-- Name: business_facet_counts; Type: TABLE; Schema: horsegpt_read; Owner: -
--

CREATE TABLE horsegpt_read.business_facet_counts (
    ord integer NOT NULL,
    facet text NOT NULL,
    value text,
    n bigint NOT NULL
);
ALTER TABLE ONLY horsegpt_read.business_facet_counts ALTER COLUMN ord SET (pg_attver=87649479352);
ALTER TABLE ONLY horsegpt_read.business_facet_counts ALTER COLUMN facet SET (pg_attver=87649479352);
ALTER TABLE ONLY horsegpt_read.business_facet_counts ALTER COLUMN value SET (pg_attver=87649479352);
ALTER TABLE ONLY horsegpt_read.business_facet_counts ALTER COLUMN n SET (pg_attver=87649479352);


--
-- Name: businesses; Type: TABLE; Schema: horsegpt_read; Owner: -
--

CREATE TABLE horsegpt_read.businesses (
    listing_id text NOT NULL,
    slug text NOT NULL,
    name text NOT NULL,
    type_label text,
    page_kind text NOT NULL,
    disciplines text[] DEFAULT '{}'::text[] NOT NULL,
    city text,
    state text,
    website text,
    phones text[] DEFAULT '{}'::text[] NOT NULL,
    emails text[] DEFAULT '{}'::text[] NOT NULL,
    address text,
    hours text,
    links jsonb DEFAULT '{}'::jsonb NOT NULL,
    description text,
    listing_group text DEFAULT 'equine'::text NOT NULL,
    hidden boolean DEFAULT false NOT NULL,
    hidden_reason text,
    built_at timestamp with time zone DEFAULT now() NOT NULL,
    google_rating numeric(2,1),
    google_reviews integer,
    closed boolean DEFAULT false NOT NULL,
    services text[] DEFAULT '{}'::text[] NOT NULL,
    lat double precision,
    lng double precision,
    geo_precision text,
    geo_source text,
    main_type text DEFAULT 'unsure'::text NOT NULL,
    type_tags text[] DEFAULT '{}'::text[] NOT NULL,
    type_basis text,
    breeds text[] DEFAULT '{}'::text[] NOT NULL,
    website_dead boolean DEFAULT false NOT NULL,
    CONSTRAINT businesses_geo_precision_check CHECK ((geo_precision = ANY (ARRAY['street'::text, 'zip'::text, 'town'::text, 'admin'::text]))),
    CONSTRAINT businesses_listing_group_check CHECK ((listing_group = ANY (ARRAY['equine'::text, 'non_equine'::text]))),
    CONSTRAINT businesses_page_kind_check CHECK ((page_kind = ANY (ARRAY['farm'::text, 'business'::text, 'trainer'::text, 'organization'::text, 'event'::text]))),
    CONSTRAINT businesses_state_check CHECK (((state IS NULL) OR (state ~ '^[A-Z]{2}$'::text))),
    CONSTRAINT businesses_website_check CHECK (((website IS NULL) OR (website ~ '^https?://[^ ]+$'::text)))
);
ALTER TABLE ONLY horsegpt_read.businesses ALTER COLUMN listing_id SET (pg_attver=74784422336);
ALTER TABLE ONLY horsegpt_read.businesses ALTER COLUMN slug SET (pg_attver=74784422336);
ALTER TABLE ONLY horsegpt_read.businesses ALTER COLUMN name SET (pg_attver=74784422336);
ALTER TABLE ONLY horsegpt_read.businesses ALTER COLUMN type_label SET (pg_attver=74784422336);
ALTER TABLE ONLY horsegpt_read.businesses ALTER COLUMN page_kind SET (pg_attver=74784422336);
ALTER TABLE ONLY horsegpt_read.businesses ALTER COLUMN disciplines SET (pg_attver=74784422336);
ALTER TABLE ONLY horsegpt_read.businesses ALTER COLUMN city SET (pg_attver=74784422336);
ALTER TABLE ONLY horsegpt_read.businesses ALTER COLUMN state SET (pg_attver=74784422336);
ALTER TABLE ONLY horsegpt_read.businesses ALTER COLUMN website SET (pg_attver=74784422336);
ALTER TABLE ONLY horsegpt_read.businesses ALTER COLUMN phones SET (pg_attver=74784422336);
ALTER TABLE ONLY horsegpt_read.businesses ALTER COLUMN emails SET (pg_attver=74784422336);
ALTER TABLE ONLY horsegpt_read.businesses ALTER COLUMN address SET (pg_attver=74784422336);
ALTER TABLE ONLY horsegpt_read.businesses ALTER COLUMN hours SET (pg_attver=74784422336);
ALTER TABLE ONLY horsegpt_read.businesses ALTER COLUMN links SET (pg_attver=74784422336);
ALTER TABLE ONLY horsegpt_read.businesses ALTER COLUMN description SET (pg_attver=74784422336);
ALTER TABLE ONLY horsegpt_read.businesses ALTER COLUMN listing_group SET (pg_attver=74784422336);
ALTER TABLE ONLY horsegpt_read.businesses ALTER COLUMN hidden SET (pg_attver=74784422336);
ALTER TABLE ONLY horsegpt_read.businesses ALTER COLUMN hidden_reason SET (pg_attver=74784422336);
ALTER TABLE ONLY horsegpt_read.businesses ALTER COLUMN built_at SET (pg_attver=74784422336);
ALTER TABLE ONLY horsegpt_read.businesses ALTER COLUMN google_rating SET (pg_attver=76427450976);
ALTER TABLE ONLY horsegpt_read.businesses ALTER COLUMN google_reviews SET (pg_attver=76427453776);
ALTER TABLE ONLY horsegpt_read.businesses ALTER COLUMN closed SET (pg_attver=76427454528);
ALTER TABLE ONLY horsegpt_read.businesses ALTER COLUMN services SET (pg_attver=76427456728);
ALTER TABLE ONLY horsegpt_read.businesses ALTER COLUMN lat SET (pg_attver=77064518968);
ALTER TABLE ONLY horsegpt_read.businesses ALTER COLUMN lng SET (pg_attver=77064521848);
ALTER TABLE ONLY horsegpt_read.businesses ALTER COLUMN geo_precision SET (pg_attver=77064522584);
ALTER TABLE ONLY horsegpt_read.businesses ALTER COLUMN geo_source SET (pg_attver=77064523336);
ALTER TABLE ONLY horsegpt_read.businesses ALTER COLUMN main_type SET (pg_attver=78008337552);
ALTER TABLE ONLY horsegpt_read.businesses ALTER COLUMN type_tags SET (pg_attver=78008339776);
ALTER TABLE ONLY horsegpt_read.businesses ALTER COLUMN type_basis SET (pg_attver=78008341944);
ALTER TABLE ONLY horsegpt_read.businesses ALTER COLUMN breeds SET (pg_attver=80524525664);
ALTER TABLE ONLY horsegpt_read.businesses ALTER COLUMN website_dead SET (pg_attver=84265032280);

ALTER TABLE ONLY horsegpt_read.businesses FORCE ROW LEVEL SECURITY;


--
-- Name: businesses_bak_20261216c; Type: TABLE; Schema: horsegpt_read; Owner: -
--

CREATE TABLE horsegpt_read.businesses_bak_20261216c (
    listing_id text,
    slug text,
    name text,
    type_label text,
    page_kind text,
    disciplines text[],
    city text,
    state text,
    website text,
    phones text[],
    emails text[],
    address text,
    hours text,
    links jsonb,
    description text,
    listing_group text,
    hidden boolean,
    hidden_reason text,
    built_at timestamp with time zone
);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216c ALTER COLUMN listing_id SET (pg_attver=76387711584);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216c ALTER COLUMN slug SET (pg_attver=76387711584);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216c ALTER COLUMN name SET (pg_attver=76387711584);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216c ALTER COLUMN type_label SET (pg_attver=76387711584);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216c ALTER COLUMN page_kind SET (pg_attver=76387711584);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216c ALTER COLUMN disciplines SET (pg_attver=76387711584);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216c ALTER COLUMN city SET (pg_attver=76387711584);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216c ALTER COLUMN state SET (pg_attver=76387711584);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216c ALTER COLUMN website SET (pg_attver=76387711584);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216c ALTER COLUMN phones SET (pg_attver=76387711584);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216c ALTER COLUMN emails SET (pg_attver=76387711584);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216c ALTER COLUMN address SET (pg_attver=76387711584);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216c ALTER COLUMN hours SET (pg_attver=76387711584);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216c ALTER COLUMN links SET (pg_attver=76387711584);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216c ALTER COLUMN description SET (pg_attver=76387711584);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216c ALTER COLUMN listing_group SET (pg_attver=76387711584);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216c ALTER COLUMN hidden SET (pg_attver=76387711584);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216c ALTER COLUMN hidden_reason SET (pg_attver=76387711584);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216c ALTER COLUMN built_at SET (pg_attver=76387711584);


--
-- Name: businesses_bak_20261216d; Type: TABLE; Schema: horsegpt_read; Owner: -
--

CREATE TABLE horsegpt_read.businesses_bak_20261216d (
    listing_id text,
    slug text,
    name text,
    type_label text,
    page_kind text,
    disciplines text[],
    city text,
    state text,
    website text,
    phones text[],
    emails text[],
    address text,
    hours text,
    links jsonb,
    description text,
    listing_group text,
    hidden boolean,
    hidden_reason text,
    built_at timestamp with time zone,
    google_rating numeric(2,1),
    google_reviews integer,
    closed boolean,
    services text[]
);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216d ALTER COLUMN listing_id SET (pg_attver=76705444088);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216d ALTER COLUMN slug SET (pg_attver=76705444088);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216d ALTER COLUMN name SET (pg_attver=76705444088);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216d ALTER COLUMN type_label SET (pg_attver=76705444088);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216d ALTER COLUMN page_kind SET (pg_attver=76705444088);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216d ALTER COLUMN disciplines SET (pg_attver=76705444088);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216d ALTER COLUMN city SET (pg_attver=76705444088);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216d ALTER COLUMN state SET (pg_attver=76705444088);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216d ALTER COLUMN website SET (pg_attver=76705444088);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216d ALTER COLUMN phones SET (pg_attver=76705444088);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216d ALTER COLUMN emails SET (pg_attver=76705444088);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216d ALTER COLUMN address SET (pg_attver=76705444088);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216d ALTER COLUMN hours SET (pg_attver=76705444088);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216d ALTER COLUMN links SET (pg_attver=76705444088);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216d ALTER COLUMN description SET (pg_attver=76705444088);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216d ALTER COLUMN listing_group SET (pg_attver=76705444088);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216d ALTER COLUMN hidden SET (pg_attver=76705444088);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216d ALTER COLUMN hidden_reason SET (pg_attver=76705444088);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216d ALTER COLUMN built_at SET (pg_attver=76705444088);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216d ALTER COLUMN google_rating SET (pg_attver=76705444088);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216d ALTER COLUMN google_reviews SET (pg_attver=76705444088);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216d ALTER COLUMN closed SET (pg_attver=76705444088);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216d ALTER COLUMN services SET (pg_attver=76705444088);


--
-- Name: businesses_bak_20261216e; Type: TABLE; Schema: horsegpt_read; Owner: -
--

CREATE TABLE horsegpt_read.businesses_bak_20261216e (
    listing_id text,
    slug text,
    name text,
    type_label text,
    page_kind text,
    disciplines text[],
    city text,
    state text,
    website text,
    phones text[],
    emails text[],
    address text,
    hours text,
    links jsonb,
    description text,
    listing_group text,
    hidden boolean,
    hidden_reason text,
    built_at timestamp with time zone,
    google_rating numeric(2,1),
    google_reviews integer,
    closed boolean,
    services text[]
);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216e ALTER COLUMN listing_id SET (pg_attver=77024216584);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216e ALTER COLUMN slug SET (pg_attver=77024216584);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216e ALTER COLUMN name SET (pg_attver=77024216584);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216e ALTER COLUMN type_label SET (pg_attver=77024216584);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216e ALTER COLUMN page_kind SET (pg_attver=77024216584);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216e ALTER COLUMN disciplines SET (pg_attver=77024216584);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216e ALTER COLUMN city SET (pg_attver=77024216584);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216e ALTER COLUMN state SET (pg_attver=77024216584);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216e ALTER COLUMN website SET (pg_attver=77024216584);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216e ALTER COLUMN phones SET (pg_attver=77024216584);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216e ALTER COLUMN emails SET (pg_attver=77024216584);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216e ALTER COLUMN address SET (pg_attver=77024216584);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216e ALTER COLUMN hours SET (pg_attver=77024216584);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216e ALTER COLUMN links SET (pg_attver=77024216584);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216e ALTER COLUMN description SET (pg_attver=77024216584);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216e ALTER COLUMN listing_group SET (pg_attver=77024216584);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216e ALTER COLUMN hidden SET (pg_attver=77024216584);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216e ALTER COLUMN hidden_reason SET (pg_attver=77024216584);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216e ALTER COLUMN built_at SET (pg_attver=77024216584);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216e ALTER COLUMN google_rating SET (pg_attver=77024216584);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216e ALTER COLUMN google_reviews SET (pg_attver=77024216584);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216e ALTER COLUMN closed SET (pg_attver=77024216584);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216e ALTER COLUMN services SET (pg_attver=77024216584);


--
-- Name: businesses_bak_20261216g; Type: TABLE; Schema: horsegpt_read; Owner: -
--

CREATE TABLE horsegpt_read.businesses_bak_20261216g (
    listing_id text,
    slug text,
    name text,
    type_label text,
    page_kind text,
    disciplines text[],
    city text,
    state text,
    website text,
    phones text[],
    emails text[],
    address text,
    hours text,
    links jsonb,
    description text,
    listing_group text,
    hidden boolean,
    hidden_reason text,
    built_at timestamp with time zone,
    google_rating numeric(2,1),
    google_reviews integer,
    closed boolean,
    services text[],
    lat double precision,
    lng double precision,
    geo_precision text,
    geo_source text
);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216g ALTER COLUMN listing_id SET (pg_attver=77949007232);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216g ALTER COLUMN slug SET (pg_attver=77949007232);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216g ALTER COLUMN name SET (pg_attver=77949007232);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216g ALTER COLUMN type_label SET (pg_attver=77949007232);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216g ALTER COLUMN page_kind SET (pg_attver=77949007232);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216g ALTER COLUMN disciplines SET (pg_attver=77949007232);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216g ALTER COLUMN city SET (pg_attver=77949007232);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216g ALTER COLUMN state SET (pg_attver=77949007232);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216g ALTER COLUMN website SET (pg_attver=77949007232);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216g ALTER COLUMN phones SET (pg_attver=77949007232);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216g ALTER COLUMN emails SET (pg_attver=77949007232);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216g ALTER COLUMN address SET (pg_attver=77949007232);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216g ALTER COLUMN hours SET (pg_attver=77949007232);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216g ALTER COLUMN links SET (pg_attver=77949007232);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216g ALTER COLUMN description SET (pg_attver=77949007232);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216g ALTER COLUMN listing_group SET (pg_attver=77949007232);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216g ALTER COLUMN hidden SET (pg_attver=77949007232);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216g ALTER COLUMN hidden_reason SET (pg_attver=77949007232);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216g ALTER COLUMN built_at SET (pg_attver=77949007232);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216g ALTER COLUMN google_rating SET (pg_attver=77949007232);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216g ALTER COLUMN google_reviews SET (pg_attver=77949007232);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216g ALTER COLUMN closed SET (pg_attver=77949007232);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216g ALTER COLUMN services SET (pg_attver=77949007232);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216g ALTER COLUMN lat SET (pg_attver=77949007232);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216g ALTER COLUMN lng SET (pg_attver=77949007232);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216g ALTER COLUMN geo_precision SET (pg_attver=77949007232);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216g ALTER COLUMN geo_source SET (pg_attver=77949007232);


--
-- Name: businesses_bak_20261216h; Type: TABLE; Schema: horsegpt_read; Owner: -
--

CREATE TABLE horsegpt_read.businesses_bak_20261216h (
    listing_id text,
    slug text,
    name text,
    type_label text,
    page_kind text,
    disciplines text[],
    city text,
    state text,
    website text,
    phones text[],
    emails text[],
    address text,
    hours text,
    links jsonb,
    description text,
    listing_group text,
    hidden boolean,
    hidden_reason text,
    built_at timestamp with time zone,
    google_rating numeric(2,1),
    google_reviews integer,
    closed boolean,
    services text[],
    lat double precision,
    lng double precision,
    geo_precision text,
    geo_source text,
    main_type text,
    type_tags text[],
    type_basis text
);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216h ALTER COLUMN listing_id SET (pg_attver=80463535744);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216h ALTER COLUMN slug SET (pg_attver=80463535744);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216h ALTER COLUMN name SET (pg_attver=80463535744);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216h ALTER COLUMN type_label SET (pg_attver=80463535744);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216h ALTER COLUMN page_kind SET (pg_attver=80463535744);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216h ALTER COLUMN disciplines SET (pg_attver=80463535744);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216h ALTER COLUMN city SET (pg_attver=80463535744);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216h ALTER COLUMN state SET (pg_attver=80463535744);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216h ALTER COLUMN website SET (pg_attver=80463535744);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216h ALTER COLUMN phones SET (pg_attver=80463535744);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216h ALTER COLUMN emails SET (pg_attver=80463535744);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216h ALTER COLUMN address SET (pg_attver=80463535744);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216h ALTER COLUMN hours SET (pg_attver=80463535744);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216h ALTER COLUMN links SET (pg_attver=80463535744);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216h ALTER COLUMN description SET (pg_attver=80463535744);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216h ALTER COLUMN listing_group SET (pg_attver=80463535744);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216h ALTER COLUMN hidden SET (pg_attver=80463535744);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216h ALTER COLUMN hidden_reason SET (pg_attver=80463535744);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216h ALTER COLUMN built_at SET (pg_attver=80463535744);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216h ALTER COLUMN google_rating SET (pg_attver=80463535744);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216h ALTER COLUMN google_reviews SET (pg_attver=80463535744);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216h ALTER COLUMN closed SET (pg_attver=80463535744);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216h ALTER COLUMN services SET (pg_attver=80463535744);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216h ALTER COLUMN lat SET (pg_attver=80463535744);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216h ALTER COLUMN lng SET (pg_attver=80463535744);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216h ALTER COLUMN geo_precision SET (pg_attver=80463535744);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216h ALTER COLUMN geo_source SET (pg_attver=80463535744);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216h ALTER COLUMN main_type SET (pg_attver=80463535744);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216h ALTER COLUMN type_tags SET (pg_attver=80463535744);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216h ALTER COLUMN type_basis SET (pg_attver=80463535744);


--
-- Name: businesses_bak_20261216i; Type: TABLE; Schema: horsegpt_read; Owner: -
--

CREATE TABLE horsegpt_read.businesses_bak_20261216i (
    listing_id text,
    slug text,
    name text,
    type_label text,
    page_kind text,
    disciplines text[],
    city text,
    state text,
    website text,
    phones text[],
    emails text[],
    address text,
    hours text,
    links jsonb,
    description text,
    listing_group text,
    hidden boolean,
    hidden_reason text,
    built_at timestamp with time zone,
    google_rating numeric(2,1),
    google_reviews integer,
    closed boolean,
    services text[],
    lat double precision,
    lng double precision,
    geo_precision text,
    geo_source text,
    main_type text,
    type_tags text[],
    type_basis text,
    breeds text[]
);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216i ALTER COLUMN listing_id SET (pg_attver=83978774512);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216i ALTER COLUMN slug SET (pg_attver=83978774512);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216i ALTER COLUMN name SET (pg_attver=83978774512);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216i ALTER COLUMN type_label SET (pg_attver=83978774512);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216i ALTER COLUMN page_kind SET (pg_attver=83978774512);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216i ALTER COLUMN disciplines SET (pg_attver=83978774512);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216i ALTER COLUMN city SET (pg_attver=83978774512);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216i ALTER COLUMN state SET (pg_attver=83978774512);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216i ALTER COLUMN website SET (pg_attver=83978774512);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216i ALTER COLUMN phones SET (pg_attver=83978774512);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216i ALTER COLUMN emails SET (pg_attver=83978774512);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216i ALTER COLUMN address SET (pg_attver=83978774512);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216i ALTER COLUMN hours SET (pg_attver=83978774512);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216i ALTER COLUMN links SET (pg_attver=83978774512);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216i ALTER COLUMN description SET (pg_attver=83978774512);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216i ALTER COLUMN listing_group SET (pg_attver=83978774512);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216i ALTER COLUMN hidden SET (pg_attver=83978774512);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216i ALTER COLUMN hidden_reason SET (pg_attver=83978774512);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216i ALTER COLUMN built_at SET (pg_attver=83978774512);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216i ALTER COLUMN google_rating SET (pg_attver=83978774512);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216i ALTER COLUMN google_reviews SET (pg_attver=83978774512);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216i ALTER COLUMN closed SET (pg_attver=83978774512);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216i ALTER COLUMN services SET (pg_attver=83978774512);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216i ALTER COLUMN lat SET (pg_attver=83978774512);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216i ALTER COLUMN lng SET (pg_attver=83978774512);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216i ALTER COLUMN geo_precision SET (pg_attver=83978774512);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216i ALTER COLUMN geo_source SET (pg_attver=83978774512);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216i ALTER COLUMN main_type SET (pg_attver=83978774512);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216i ALTER COLUMN type_tags SET (pg_attver=83978774512);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216i ALTER COLUMN type_basis SET (pg_attver=83978774512);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216i ALTER COLUMN breeds SET (pg_attver=83978774512);


--
-- Name: businesses_bak_20261216j; Type: TABLE; Schema: horsegpt_read; Owner: -
--

CREATE TABLE horsegpt_read.businesses_bak_20261216j (
    listing_id text,
    slug text,
    name text,
    type_label text,
    page_kind text,
    disciplines text[],
    city text,
    state text,
    website text,
    phones text[],
    emails text[],
    address text,
    hours text,
    links jsonb,
    description text,
    listing_group text,
    hidden boolean,
    hidden_reason text,
    built_at timestamp with time zone,
    google_rating numeric(2,1),
    google_reviews integer,
    closed boolean,
    services text[],
    lat double precision,
    lng double precision,
    geo_precision text,
    geo_source text,
    main_type text,
    type_tags text[],
    type_basis text,
    breeds text[],
    website_dead boolean
);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216j ALTER COLUMN listing_id SET (pg_attver=84429040728);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216j ALTER COLUMN slug SET (pg_attver=84429040728);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216j ALTER COLUMN name SET (pg_attver=84429040728);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216j ALTER COLUMN type_label SET (pg_attver=84429040728);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216j ALTER COLUMN page_kind SET (pg_attver=84429040728);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216j ALTER COLUMN disciplines SET (pg_attver=84429040728);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216j ALTER COLUMN city SET (pg_attver=84429040728);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216j ALTER COLUMN state SET (pg_attver=84429040728);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216j ALTER COLUMN website SET (pg_attver=84429040728);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216j ALTER COLUMN phones SET (pg_attver=84429040728);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216j ALTER COLUMN emails SET (pg_attver=84429040728);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216j ALTER COLUMN address SET (pg_attver=84429040728);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216j ALTER COLUMN hours SET (pg_attver=84429040728);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216j ALTER COLUMN links SET (pg_attver=84429040728);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216j ALTER COLUMN description SET (pg_attver=84429040728);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216j ALTER COLUMN listing_group SET (pg_attver=84429040728);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216j ALTER COLUMN hidden SET (pg_attver=84429040728);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216j ALTER COLUMN hidden_reason SET (pg_attver=84429040728);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216j ALTER COLUMN built_at SET (pg_attver=84429040728);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216j ALTER COLUMN google_rating SET (pg_attver=84429040728);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216j ALTER COLUMN google_reviews SET (pg_attver=84429040728);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216j ALTER COLUMN closed SET (pg_attver=84429040728);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216j ALTER COLUMN services SET (pg_attver=84429040728);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216j ALTER COLUMN lat SET (pg_attver=84429040728);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216j ALTER COLUMN lng SET (pg_attver=84429040728);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216j ALTER COLUMN geo_precision SET (pg_attver=84429040728);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216j ALTER COLUMN geo_source SET (pg_attver=84429040728);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216j ALTER COLUMN main_type SET (pg_attver=84429040728);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216j ALTER COLUMN type_tags SET (pg_attver=84429040728);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216j ALTER COLUMN type_basis SET (pg_attver=84429040728);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216j ALTER COLUMN breeds SET (pg_attver=84429040728);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216j ALTER COLUMN website_dead SET (pg_attver=84429040728);


--
-- Name: businesses_bak_20261216m; Type: TABLE; Schema: horsegpt_read; Owner: -
--

CREATE TABLE horsegpt_read.businesses_bak_20261216m (
    listing_id text,
    lat double precision,
    lng double precision,
    geo_precision text,
    geo_source text
);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216m ALTER COLUMN listing_id SET (pg_attver=85841012016);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216m ALTER COLUMN lat SET (pg_attver=85841012016);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216m ALTER COLUMN lng SET (pg_attver=85841012016);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216m ALTER COLUMN geo_precision SET (pg_attver=85841012016);
ALTER TABLE ONLY horsegpt_read.businesses_bak_20261216m ALTER COLUMN geo_source SET (pg_attver=85841012016);


--
-- Name: claim_contacts; Type: TABLE; Schema: horsegpt_read; Owner: -
--

CREATE TABLE horsegpt_read.claim_contacts (
    name_norm text NOT NULL,
    state text,
    phone10 text,
    email text,
    source text NOT NULL,
    source_ref text
);
ALTER TABLE ONLY horsegpt_read.claim_contacts ALTER COLUMN name_norm SET (pg_attver=84613708008);
ALTER TABLE ONLY horsegpt_read.claim_contacts ALTER COLUMN state SET (pg_attver=84613708008);
ALTER TABLE ONLY horsegpt_read.claim_contacts ALTER COLUMN phone10 SET (pg_attver=84613708008);
ALTER TABLE ONLY horsegpt_read.claim_contacts ALTER COLUMN email SET (pg_attver=84613708008);
ALTER TABLE ONLY horsegpt_read.claim_contacts ALTER COLUMN source SET (pg_attver=84613708008);
ALTER TABLE ONLY horsegpt_read.claim_contacts ALTER COLUMN source_ref SET (pg_attver=84613708008);


--
-- Name: discipline_counts; Type: TABLE; Schema: horsegpt_read; Owner: -
--

CREATE TABLE horsegpt_read.discipline_counts (
    discipline_id text NOT NULL,
    name text,
    family text,
    results bigint,
    events bigint,
    first_year integer,
    last_year integer
);
ALTER TABLE ONLY horsegpt_read.discipline_counts ALTER COLUMN discipline_id SET (pg_attver=73686162824);
ALTER TABLE ONLY horsegpt_read.discipline_counts ALTER COLUMN name SET (pg_attver=73686162824);
ALTER TABLE ONLY horsegpt_read.discipline_counts ALTER COLUMN family SET (pg_attver=73686162824);
ALTER TABLE ONLY horsegpt_read.discipline_counts ALTER COLUMN results SET (pg_attver=73686162824);
ALTER TABLE ONLY horsegpt_read.discipline_counts ALTER COLUMN events SET (pg_attver=73686162824);
ALTER TABLE ONLY horsegpt_read.discipline_counts ALTER COLUMN first_year SET (pg_attver=73686162824);
ALTER TABLE ONLY horsegpt_read.discipline_counts ALTER COLUMN last_year SET (pg_attver=73686162824);


--
-- Name: ent_archive; Type: TABLE; Schema: horsegpt_read; Owner: -
--

CREATE TABLE horsegpt_read.ent_archive (
    id bigint NOT NULL,
    tbl text NOT NULL,
    slug text NOT NULL,
    name text,
    rule text NOT NULL,
    row_data jsonb NOT NULL,
    archived_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT ent_archive_tbl_check CHECK ((tbl = ANY (ARRAY['ent_horse'::text, 'ent_person'::text, 'ent_horse_person'::text, 'ent_sale'::text])))
);
ALTER TABLE ONLY horsegpt_read.ent_archive ALTER COLUMN id SET (pg_attver=84355923648);
ALTER TABLE ONLY horsegpt_read.ent_archive ALTER COLUMN tbl SET (pg_attver=84355923648);
ALTER TABLE ONLY horsegpt_read.ent_archive ALTER COLUMN slug SET (pg_attver=84355923648);
ALTER TABLE ONLY horsegpt_read.ent_archive ALTER COLUMN name SET (pg_attver=84355923648);
ALTER TABLE ONLY horsegpt_read.ent_archive ALTER COLUMN rule SET (pg_attver=84355923648);
ALTER TABLE ONLY horsegpt_read.ent_archive ALTER COLUMN row_data SET (pg_attver=84355923648);
ALTER TABLE ONLY horsegpt_read.ent_archive ALTER COLUMN archived_at SET (pg_attver=84355923648);


--
-- Name: ent_archive_id_seq; Type: SEQUENCE; Schema: horsegpt_read; Owner: -
--

CREATE SEQUENCE horsegpt_read.ent_archive_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: ent_archive_id_seq; Type: SEQUENCE OWNED BY; Schema: horsegpt_read; Owner: -
--

ALTER SEQUENCE horsegpt_read.ent_archive_id_seq OWNED BY horsegpt_read.ent_archive.id;


--
-- Name: ent_horse; Type: TABLE; Schema: horsegpt_read; Owner: -
--

CREATE TABLE horsegpt_read.ent_horse (
    slug text NOT NULL,
    name text,
    name_norm text,
    sex text,
    breed text,
    foal_year integer,
    color text,
    sire_slug text,
    dam_slug text,
    sire_name text,
    dam_name text,
    dam_sire_name text,
    sire_source text,
    breeder_slug text,
    results integer,
    money numeric,
    sales integer,
    offspring integer,
    is_sire boolean,
    is_dam boolean,
    sources jsonb,
    first_year integer,
    last_year integer
);
ALTER TABLE ONLY horsegpt_read.ent_horse ALTER COLUMN slug SET (pg_attver=81923380616);
ALTER TABLE ONLY horsegpt_read.ent_horse ALTER COLUMN name SET (pg_attver=81923380616);
ALTER TABLE ONLY horsegpt_read.ent_horse ALTER COLUMN name_norm SET (pg_attver=81923380616);
ALTER TABLE ONLY horsegpt_read.ent_horse ALTER COLUMN sex SET (pg_attver=81923380616);
ALTER TABLE ONLY horsegpt_read.ent_horse ALTER COLUMN breed SET (pg_attver=81923380616);
ALTER TABLE ONLY horsegpt_read.ent_horse ALTER COLUMN foal_year SET (pg_attver=81923380616);
ALTER TABLE ONLY horsegpt_read.ent_horse ALTER COLUMN color SET (pg_attver=81923380616);
ALTER TABLE ONLY horsegpt_read.ent_horse ALTER COLUMN sire_slug SET (pg_attver=81923380616);
ALTER TABLE ONLY horsegpt_read.ent_horse ALTER COLUMN dam_slug SET (pg_attver=81923380616);
ALTER TABLE ONLY horsegpt_read.ent_horse ALTER COLUMN sire_name SET (pg_attver=81923380616);
ALTER TABLE ONLY horsegpt_read.ent_horse ALTER COLUMN dam_name SET (pg_attver=81923380616);
ALTER TABLE ONLY horsegpt_read.ent_horse ALTER COLUMN dam_sire_name SET (pg_attver=81923380616);
ALTER TABLE ONLY horsegpt_read.ent_horse ALTER COLUMN sire_source SET (pg_attver=81923380616);
ALTER TABLE ONLY horsegpt_read.ent_horse ALTER COLUMN breeder_slug SET (pg_attver=81923380616);
ALTER TABLE ONLY horsegpt_read.ent_horse ALTER COLUMN results SET (pg_attver=81923380616);
ALTER TABLE ONLY horsegpt_read.ent_horse ALTER COLUMN money SET (pg_attver=81923380616);
ALTER TABLE ONLY horsegpt_read.ent_horse ALTER COLUMN sales SET (pg_attver=81923380616);
ALTER TABLE ONLY horsegpt_read.ent_horse ALTER COLUMN offspring SET (pg_attver=81923380616);
ALTER TABLE ONLY horsegpt_read.ent_horse ALTER COLUMN is_sire SET (pg_attver=81923380616);
ALTER TABLE ONLY horsegpt_read.ent_horse ALTER COLUMN is_dam SET (pg_attver=81923380616);
ALTER TABLE ONLY horsegpt_read.ent_horse ALTER COLUMN sources SET (pg_attver=81923380616);
ALTER TABLE ONLY horsegpt_read.ent_horse ALTER COLUMN first_year SET (pg_attver=81923380616);
ALTER TABLE ONLY horsegpt_read.ent_horse ALTER COLUMN last_year SET (pg_attver=81923380616);


--
-- Name: ent_horse_person; Type: TABLE; Schema: horsegpt_read; Owner: -
--

CREATE TABLE horsegpt_read.ent_horse_person (
    horse_slug text,
    person_slug text,
    role text,
    n integer,
    first_date date,
    last_date date
);
ALTER TABLE ONLY horsegpt_read.ent_horse_person ALTER COLUMN horse_slug SET (pg_attver=82614412880);
ALTER TABLE ONLY horsegpt_read.ent_horse_person ALTER COLUMN person_slug SET (pg_attver=82614412880);
ALTER TABLE ONLY horsegpt_read.ent_horse_person ALTER COLUMN role SET (pg_attver=82614412880);
ALTER TABLE ONLY horsegpt_read.ent_horse_person ALTER COLUMN n SET (pg_attver=82614412880);
ALTER TABLE ONLY horsegpt_read.ent_horse_person ALTER COLUMN first_date SET (pg_attver=82614412880);
ALTER TABLE ONLY horsegpt_read.ent_horse_person ALTER COLUMN last_date SET (pg_attver=82614412880);


--
-- Name: ent_keep; Type: TABLE; Schema: horsegpt_read; Owner: -
--

CREATE TABLE horsegpt_read.ent_keep (
    kind text NOT NULL,
    slug text NOT NULL,
    note text,
    added_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT ent_keep_kind_check CHECK ((kind = ANY (ARRAY['horse'::text, 'person'::text])))
);
ALTER TABLE ONLY horsegpt_read.ent_keep ALTER COLUMN kind SET (pg_attver=84355973912);
ALTER TABLE ONLY horsegpt_read.ent_keep ALTER COLUMN slug SET (pg_attver=84355973912);
ALTER TABLE ONLY horsegpt_read.ent_keep ALTER COLUMN note SET (pg_attver=84355973912);
ALTER TABLE ONLY horsegpt_read.ent_keep ALTER COLUMN added_at SET (pg_attver=84355973912);


--
-- Name: ent_maybe_same; Type: TABLE; Schema: horsegpt_read; Owner: -
--

CREATE TABLE horsegpt_read.ent_maybe_same (
    kind text NOT NULL,
    slug_a text NOT NULL,
    slug_b text NOT NULL,
    reason text NOT NULL,
    score numeric(3,2) NOT NULL,
    status text DEFAULT 'open'::text NOT NULL,
    decided_by text,
    decided_at timestamp with time zone,
    note text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT ent_maybe_same_check CHECK ((slug_a < slug_b)),
    CONSTRAINT ent_maybe_same_kind_check CHECK ((kind = ANY (ARRAY['person'::text, 'horse'::text]))),
    CONSTRAINT ent_maybe_same_status_check CHECK ((status = ANY (ARRAY['open'::text, 'same'::text, 'different'::text])))
);
ALTER TABLE ONLY horsegpt_read.ent_maybe_same ALTER COLUMN kind SET (pg_attver=85765171616);
ALTER TABLE ONLY horsegpt_read.ent_maybe_same ALTER COLUMN slug_a SET (pg_attver=85765171616);
ALTER TABLE ONLY horsegpt_read.ent_maybe_same ALTER COLUMN slug_b SET (pg_attver=85765171616);
ALTER TABLE ONLY horsegpt_read.ent_maybe_same ALTER COLUMN reason SET (pg_attver=85765171616);
ALTER TABLE ONLY horsegpt_read.ent_maybe_same ALTER COLUMN score SET (pg_attver=85765171616);
ALTER TABLE ONLY horsegpt_read.ent_maybe_same ALTER COLUMN status SET (pg_attver=85765171616);
ALTER TABLE ONLY horsegpt_read.ent_maybe_same ALTER COLUMN decided_by SET (pg_attver=85765171616);
ALTER TABLE ONLY horsegpt_read.ent_maybe_same ALTER COLUMN decided_at SET (pg_attver=85765171616);
ALTER TABLE ONLY horsegpt_read.ent_maybe_same ALTER COLUMN note SET (pg_attver=85765171616);
ALTER TABLE ONLY horsegpt_read.ent_maybe_same ALTER COLUMN created_at SET (pg_attver=85765171616);


--
-- Name: ent_nick; Type: TABLE; Schema: horsegpt_read; Owner: -
--

CREATE TABLE horsegpt_read.ent_nick (
    nick text NOT NULL,
    formal text NOT NULL
);
ALTER TABLE ONLY horsegpt_read.ent_nick ALTER COLUMN nick SET (pg_attver=85765248608);
ALTER TABLE ONLY horsegpt_read.ent_nick ALTER COLUMN formal SET (pg_attver=85765248608);


--
-- Name: ent_person; Type: TABLE; Schema: horsegpt_read; Owner: -
--

CREATE TABLE horsegpt_read.ent_person (
    slug text NOT NULL,
    name text,
    name_norm text,
    roles text[],
    city text,
    state text,
    results integer,
    money numeric,
    horses integer,
    sources jsonb
);
ALTER TABLE ONLY horsegpt_read.ent_person ALTER COLUMN slug SET (pg_attver=82782314328);
ALTER TABLE ONLY horsegpt_read.ent_person ALTER COLUMN name SET (pg_attver=82782314328);
ALTER TABLE ONLY horsegpt_read.ent_person ALTER COLUMN name_norm SET (pg_attver=82782314328);
ALTER TABLE ONLY horsegpt_read.ent_person ALTER COLUMN roles SET (pg_attver=82782314328);
ALTER TABLE ONLY horsegpt_read.ent_person ALTER COLUMN city SET (pg_attver=82782314328);
ALTER TABLE ONLY horsegpt_read.ent_person ALTER COLUMN state SET (pg_attver=82782314328);
ALTER TABLE ONLY horsegpt_read.ent_person ALTER COLUMN results SET (pg_attver=82782314328);
ALTER TABLE ONLY horsegpt_read.ent_person ALTER COLUMN money SET (pg_attver=82782314328);
ALTER TABLE ONLY horsegpt_read.ent_person ALTER COLUMN horses SET (pg_attver=82782314328);
ALTER TABLE ONLY horsegpt_read.ent_person ALTER COLUMN sources SET (pg_attver=82782314328);


--
-- Name: ent_sale; Type: TABLE; Schema: horsegpt_read; Owner: -
--

CREATE TABLE horsegpt_read.ent_sale (
    horse_slug text,
    sale_name text,
    sale_date date,
    hip text,
    price numeric,
    currency text,
    status text,
    source_label text,
    source_url text
);
ALTER TABLE ONLY horsegpt_read.ent_sale ALTER COLUMN horse_slug SET (pg_attver=82227814808);
ALTER TABLE ONLY horsegpt_read.ent_sale ALTER COLUMN sale_name SET (pg_attver=82227814808);
ALTER TABLE ONLY horsegpt_read.ent_sale ALTER COLUMN sale_date SET (pg_attver=82227814808);
ALTER TABLE ONLY horsegpt_read.ent_sale ALTER COLUMN hip SET (pg_attver=82227814808);
ALTER TABLE ONLY horsegpt_read.ent_sale ALTER COLUMN price SET (pg_attver=82227814808);
ALTER TABLE ONLY horsegpt_read.ent_sale ALTER COLUMN currency SET (pg_attver=82227814808);
ALTER TABLE ONLY horsegpt_read.ent_sale ALTER COLUMN status SET (pg_attver=82227814808);
ALTER TABLE ONLY horsegpt_read.ent_sale ALTER COLUMN source_label SET (pg_attver=82227814808);
ALTER TABLE ONLY horsegpt_read.ent_sale ALTER COLUMN source_url SET (pg_attver=82227814808);


--
-- Name: ent_stats; Type: TABLE; Schema: horsegpt_read; Owner: -
--

CREATE TABLE horsegpt_read.ent_stats (
    kind text,
    total bigint
);
ALTER TABLE ONLY horsegpt_read.ent_stats ALTER COLUMN kind SET (pg_attver=83067997048);
ALTER TABLE ONLY horsegpt_read.ent_stats ALTER COLUMN total SET (pg_attver=83067997048);


--
-- Name: fix_20261216j; Type: TABLE; Schema: horsegpt_read; Owner: -
--

CREATE TABLE horsegpt_read.fix_20261216j (
    listing_id text NOT NULL,
    name text,
    old_main_type text,
    old_type_tags text[],
    old_type_basis text,
    old_services text[],
    old_disciplines text[],
    old_breeds text[],
    new_basis text
);
ALTER TABLE ONLY horsegpt_read.fix_20261216j ALTER COLUMN listing_id SET (pg_attver=84492159552);
ALTER TABLE ONLY horsegpt_read.fix_20261216j ALTER COLUMN name SET (pg_attver=84492159552);
ALTER TABLE ONLY horsegpt_read.fix_20261216j ALTER COLUMN old_main_type SET (pg_attver=84492159552);
ALTER TABLE ONLY horsegpt_read.fix_20261216j ALTER COLUMN old_type_tags SET (pg_attver=84492159552);
ALTER TABLE ONLY horsegpt_read.fix_20261216j ALTER COLUMN old_type_basis SET (pg_attver=84492159552);
ALTER TABLE ONLY horsegpt_read.fix_20261216j ALTER COLUMN old_services SET (pg_attver=84492159552);
ALTER TABLE ONLY horsegpt_read.fix_20261216j ALTER COLUMN old_disciplines SET (pg_attver=84492159552);
ALTER TABLE ONLY horsegpt_read.fix_20261216j ALTER COLUMN old_breeds SET (pg_attver=84492159552);
ALTER TABLE ONLY horsegpt_read.fix_20261216j ALTER COLUMN new_basis SET (pg_attver=84492159552);


--
-- Name: leaderboards; Type: TABLE; Schema: horsegpt_read; Owner: -
--

CREATE TABLE horsegpt_read.leaderboards (
    board text NOT NULL,
    season integer NOT NULL,
    rank integer NOT NULL,
    kind text NOT NULL,
    src text NOT NULL,
    ref text,
    name text NOT NULL,
    detail text,
    money numeric,
    results bigint
);
ALTER TABLE ONLY horsegpt_read.leaderboards ALTER COLUMN board SET (pg_attver=73686137160);
ALTER TABLE ONLY horsegpt_read.leaderboards ALTER COLUMN season SET (pg_attver=73686137160);
ALTER TABLE ONLY horsegpt_read.leaderboards ALTER COLUMN rank SET (pg_attver=73686137160);
ALTER TABLE ONLY horsegpt_read.leaderboards ALTER COLUMN kind SET (pg_attver=73686137160);
ALTER TABLE ONLY horsegpt_read.leaderboards ALTER COLUMN src SET (pg_attver=73686137160);
ALTER TABLE ONLY horsegpt_read.leaderboards ALTER COLUMN ref SET (pg_attver=73686137160);
ALTER TABLE ONLY horsegpt_read.leaderboards ALTER COLUMN name SET (pg_attver=73686137160);
ALTER TABLE ONLY horsegpt_read.leaderboards ALTER COLUMN detail SET (pg_attver=73686137160);
ALTER TABLE ONLY horsegpt_read.leaderboards ALTER COLUMN money SET (pg_attver=73686137160);
ALTER TABLE ONLY horsegpt_read.leaderboards ALTER COLUMN results SET (pg_attver=73686137160);


--
-- Name: listing_admin_log; Type: TABLE; Schema: horsegpt_read; Owner: -
--

CREATE TABLE horsegpt_read.listing_admin_log (
    id bigint NOT NULL,
    at timestamp with time zone DEFAULT now() NOT NULL,
    actor text NOT NULL,
    action text NOT NULL,
    listing_id text NOT NULL,
    other_id text,
    before jsonb,
    after jsonb,
    reason text
);
ALTER TABLE ONLY horsegpt_read.listing_admin_log ALTER COLUMN id SET (pg_attver=77205536824);
ALTER TABLE ONLY horsegpt_read.listing_admin_log ALTER COLUMN at SET (pg_attver=77205536824);
ALTER TABLE ONLY horsegpt_read.listing_admin_log ALTER COLUMN actor SET (pg_attver=77205536824);
ALTER TABLE ONLY horsegpt_read.listing_admin_log ALTER COLUMN action SET (pg_attver=77205536824);
ALTER TABLE ONLY horsegpt_read.listing_admin_log ALTER COLUMN listing_id SET (pg_attver=77205536824);
ALTER TABLE ONLY horsegpt_read.listing_admin_log ALTER COLUMN other_id SET (pg_attver=77205536824);
ALTER TABLE ONLY horsegpt_read.listing_admin_log ALTER COLUMN before SET (pg_attver=77205536824);
ALTER TABLE ONLY horsegpt_read.listing_admin_log ALTER COLUMN after SET (pg_attver=77205536824);
ALTER TABLE ONLY horsegpt_read.listing_admin_log ALTER COLUMN reason SET (pg_attver=77205536824);

ALTER TABLE ONLY horsegpt_read.listing_admin_log FORCE ROW LEVEL SECURITY;


--
-- Name: listing_admin_log_id_seq; Type: SEQUENCE; Schema: horsegpt_read; Owner: -
--

ALTER TABLE horsegpt_read.listing_admin_log ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME horsegpt_read.listing_admin_log_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: listing_google; Type: TABLE; Schema: horsegpt_read; Owner: -
--

CREATE TABLE horsegpt_read.listing_google (
    listing_id text NOT NULL,
    google_rating numeric(2,1),
    google_reviews integer,
    closed boolean DEFAULT false NOT NULL,
    matched_by text,
    as_of date DEFAULT '2026-06-30'::date NOT NULL,
    CONSTRAINT listing_google_google_rating_check CHECK (((google_rating IS NULL) OR ((google_rating >= (0)::numeric) AND (google_rating <= (5)::numeric)))),
    CONSTRAINT listing_google_google_reviews_check CHECK (((google_reviews IS NULL) OR (google_reviews >= 0)))
);
ALTER TABLE ONLY horsegpt_read.listing_google ALTER COLUMN listing_id SET (pg_attver=76424890512);
ALTER TABLE ONLY horsegpt_read.listing_google ALTER COLUMN google_rating SET (pg_attver=76424890512);
ALTER TABLE ONLY horsegpt_read.listing_google ALTER COLUMN google_reviews SET (pg_attver=76424890512);
ALTER TABLE ONLY horsegpt_read.listing_google ALTER COLUMN closed SET (pg_attver=76424890512);
ALTER TABLE ONLY horsegpt_read.listing_google ALTER COLUMN matched_by SET (pg_attver=76424890512);
ALTER TABLE ONLY horsegpt_read.listing_google ALTER COLUMN as_of SET (pg_attver=76424890512);


--
-- Name: listing_merge; Type: TABLE; Schema: horsegpt_read; Owner: -
--

CREATE TABLE horsegpt_read.listing_merge (
    dup_id text NOT NULL,
    keep_id text NOT NULL,
    rule text NOT NULL,
    prev_hidden boolean NOT NULL,
    prev_hidden_reason text,
    merged_at timestamp with time zone DEFAULT now() NOT NULL
);
ALTER TABLE ONLY horsegpt_read.listing_merge ALTER COLUMN dup_id SET (pg_attver=76965970064);
ALTER TABLE ONLY horsegpt_read.listing_merge ALTER COLUMN keep_id SET (pg_attver=76965970064);
ALTER TABLE ONLY horsegpt_read.listing_merge ALTER COLUMN rule SET (pg_attver=76965970064);
ALTER TABLE ONLY horsegpt_read.listing_merge ALTER COLUMN prev_hidden SET (pg_attver=76965970064);
ALTER TABLE ONLY horsegpt_read.listing_merge ALTER COLUMN prev_hidden_reason SET (pg_attver=76965970064);
ALTER TABLE ONLY horsegpt_read.listing_merge ALTER COLUMN merged_at SET (pg_attver=76965970064);

ALTER TABLE ONLY horsegpt_read.listing_merge FORCE ROW LEVEL SECURITY;


--
-- Name: listing_site; Type: TABLE; Schema: horsegpt_read; Owner: -
--

CREATE TABLE horsegpt_read.listing_site (
    listing_id text NOT NULL,
    status text NOT NULL,
    final_url text,
    title text,
    meta text,
    shared_host boolean DEFAULT false NOT NULL,
    fetched_at timestamp with time zone
);
ALTER TABLE ONLY horsegpt_read.listing_site ALTER COLUMN listing_id SET (pg_attver=80524541304);
ALTER TABLE ONLY horsegpt_read.listing_site ALTER COLUMN status SET (pg_attver=80524541304);
ALTER TABLE ONLY horsegpt_read.listing_site ALTER COLUMN final_url SET (pg_attver=80524541304);
ALTER TABLE ONLY horsegpt_read.listing_site ALTER COLUMN title SET (pg_attver=80524541304);
ALTER TABLE ONLY horsegpt_read.listing_site ALTER COLUMN meta SET (pg_attver=80524541304);
ALTER TABLE ONLY horsegpt_read.listing_site ALTER COLUMN shared_host SET (pg_attver=80524541304);
ALTER TABLE ONLY horsegpt_read.listing_site ALTER COLUMN fetched_at SET (pg_attver=80524541304);


--
-- Name: listing_social_site; Type: TABLE; Schema: horsegpt_read; Owner: -
--

CREATE TABLE horsegpt_read.listing_social_site (
    listing_id text NOT NULL,
    website_before text NOT NULL,
    moved_at timestamp with time zone DEFAULT now() NOT NULL
);
ALTER TABLE ONLY horsegpt_read.listing_social_site ALTER COLUMN listing_id SET (pg_attver=76427434320);
ALTER TABLE ONLY horsegpt_read.listing_social_site ALTER COLUMN website_before SET (pg_attver=76427434320);
ALTER TABLE ONLY horsegpt_read.listing_social_site ALTER COLUMN moved_at SET (pg_attver=76427434320);


--
-- Name: listing_type; Type: TABLE; Schema: horsegpt_read; Owner: -
--

CREATE TABLE horsegpt_read.listing_type (
    listing_id text NOT NULL,
    main_type text NOT NULL,
    type_tags text[] DEFAULT '{}'::text[] NOT NULL,
    type_basis text,
    type_score numeric,
    typed_at timestamp with time zone DEFAULT now() NOT NULL
);
ALTER TABLE ONLY horsegpt_read.listing_type ALTER COLUMN listing_id SET (pg_attver=77992511136);
ALTER TABLE ONLY horsegpt_read.listing_type ALTER COLUMN main_type SET (pg_attver=77992511136);
ALTER TABLE ONLY horsegpt_read.listing_type ALTER COLUMN type_tags SET (pg_attver=77992511136);
ALTER TABLE ONLY horsegpt_read.listing_type ALTER COLUMN type_basis SET (pg_attver=77992511136);
ALTER TABLE ONLY horsegpt_read.listing_type ALTER COLUMN type_score SET (pg_attver=77992511136);
ALTER TABLE ONLY horsegpt_read.listing_type ALTER COLUMN typed_at SET (pg_attver=77992511136);


--
-- Name: listing_type_bak_20261216h; Type: TABLE; Schema: horsegpt_read; Owner: -
--

CREATE TABLE horsegpt_read.listing_type_bak_20261216h (
    listing_id text,
    main_type text,
    type_tags text[],
    type_basis text,
    type_score numeric,
    typed_at timestamp with time zone
);
ALTER TABLE ONLY horsegpt_read.listing_type_bak_20261216h ALTER COLUMN listing_id SET (pg_attver=80512346536);
ALTER TABLE ONLY horsegpt_read.listing_type_bak_20261216h ALTER COLUMN main_type SET (pg_attver=80512346536);
ALTER TABLE ONLY horsegpt_read.listing_type_bak_20261216h ALTER COLUMN type_tags SET (pg_attver=80512346536);
ALTER TABLE ONLY horsegpt_read.listing_type_bak_20261216h ALTER COLUMN type_basis SET (pg_attver=80512346536);
ALTER TABLE ONLY horsegpt_read.listing_type_bak_20261216h ALTER COLUMN type_score SET (pg_attver=80512346536);
ALTER TABLE ONLY horsegpt_read.listing_type_bak_20261216h ALTER COLUMN typed_at SET (pg_attver=80512346536);


--
-- Name: listing_type_bak_20261216i; Type: TABLE; Schema: horsegpt_read; Owner: -
--

CREATE TABLE horsegpt_read.listing_type_bak_20261216i (
    listing_id text,
    main_type text,
    type_tags text[],
    type_basis text,
    type_score numeric,
    typed_at timestamp with time zone
);
ALTER TABLE ONLY horsegpt_read.listing_type_bak_20261216i ALTER COLUMN listing_id SET (pg_attver=84029146008);
ALTER TABLE ONLY horsegpt_read.listing_type_bak_20261216i ALTER COLUMN main_type SET (pg_attver=84029146008);
ALTER TABLE ONLY horsegpt_read.listing_type_bak_20261216i ALTER COLUMN type_tags SET (pg_attver=84029146008);
ALTER TABLE ONLY horsegpt_read.listing_type_bak_20261216i ALTER COLUMN type_basis SET (pg_attver=84029146008);
ALTER TABLE ONLY horsegpt_read.listing_type_bak_20261216i ALTER COLUMN type_score SET (pg_attver=84029146008);
ALTER TABLE ONLY horsegpt_read.listing_type_bak_20261216i ALTER COLUMN typed_at SET (pg_attver=84029146008);


--
-- Name: listing_type_bak_20261216j; Type: TABLE; Schema: horsegpt_read; Owner: -
--

CREATE TABLE horsegpt_read.listing_type_bak_20261216j (
    listing_id text,
    main_type text,
    type_tags text[],
    type_basis text,
    type_score numeric,
    typed_at timestamp with time zone
);
ALTER TABLE ONLY horsegpt_read.listing_type_bak_20261216j ALTER COLUMN listing_id SET (pg_attver=84479480504);
ALTER TABLE ONLY horsegpt_read.listing_type_bak_20261216j ALTER COLUMN main_type SET (pg_attver=84479480504);
ALTER TABLE ONLY horsegpt_read.listing_type_bak_20261216j ALTER COLUMN type_tags SET (pg_attver=84479480504);
ALTER TABLE ONLY horsegpt_read.listing_type_bak_20261216j ALTER COLUMN type_basis SET (pg_attver=84479480504);
ALTER TABLE ONLY horsegpt_read.listing_type_bak_20261216j ALTER COLUMN type_score SET (pg_attver=84479480504);
ALTER TABLE ONLY horsegpt_read.listing_type_bak_20261216j ALTER COLUMN typed_at SET (pg_attver=84479480504);


--
-- Name: prca_season_money; Type: TABLE; Schema: horsegpt_read; Owner: -
--

CREATE TABLE horsegpt_read.prca_season_money (
    season integer NOT NULL,
    event_code text NOT NULL,
    contestant_id text NOT NULL,
    official numeric NOT NULL,
    our_sum numeric NOT NULL,
    rodeos integer NOT NULL,
    inferred numeric DEFAULT 0 NOT NULL,
    finals boolean DEFAULT false NOT NULL,
    rule_set text NOT NULL,
    computed_at timestamp with time zone DEFAULT now() NOT NULL
);
ALTER TABLE ONLY horsegpt_read.prca_season_money ALTER COLUMN season SET (pg_attver=86855664880);
ALTER TABLE ONLY horsegpt_read.prca_season_money ALTER COLUMN event_code SET (pg_attver=86855664880);
ALTER TABLE ONLY horsegpt_read.prca_season_money ALTER COLUMN contestant_id SET (pg_attver=86855664880);
ALTER TABLE ONLY horsegpt_read.prca_season_money ALTER COLUMN official SET (pg_attver=86855664880);
ALTER TABLE ONLY horsegpt_read.prca_season_money ALTER COLUMN our_sum SET (pg_attver=86855664880);
ALTER TABLE ONLY horsegpt_read.prca_season_money ALTER COLUMN rodeos SET (pg_attver=86855664880);
ALTER TABLE ONLY horsegpt_read.prca_season_money ALTER COLUMN inferred SET (pg_attver=86855664880);
ALTER TABLE ONLY horsegpt_read.prca_season_money ALTER COLUMN finals SET (pg_attver=86855664880);
ALTER TABLE ONLY horsegpt_read.prca_season_money ALTER COLUMN rule_set SET (pg_attver=86855664880);
ALTER TABLE ONLY horsegpt_read.prca_season_money ALTER COLUMN computed_at SET (pg_attver=86855664880);


--
-- Name: results_coverage_by_source; Type: TABLE; Schema: horsegpt_read; Owner: -
--

CREATE TABLE horsegpt_read.results_coverage_by_source (
    discipline_id text NOT NULL,
    source_db text NOT NULL,
    source_table text NOT NULL,
    rows bigint NOT NULL,
    events bigint,
    first_year integer,
    last_year integer,
    refreshed_at timestamp with time zone DEFAULT now() NOT NULL
);
ALTER TABLE ONLY horsegpt_read.results_coverage_by_source ALTER COLUMN discipline_id SET (pg_attver=86104734784);
ALTER TABLE ONLY horsegpt_read.results_coverage_by_source ALTER COLUMN source_db SET (pg_attver=86104734784);
ALTER TABLE ONLY horsegpt_read.results_coverage_by_source ALTER COLUMN source_table SET (pg_attver=86104734784);
ALTER TABLE ONLY horsegpt_read.results_coverage_by_source ALTER COLUMN rows SET (pg_attver=86104734784);
ALTER TABLE ONLY horsegpt_read.results_coverage_by_source ALTER COLUMN events SET (pg_attver=86104734784);
ALTER TABLE ONLY horsegpt_read.results_coverage_by_source ALTER COLUMN first_year SET (pg_attver=86104734784);
ALTER TABLE ONLY horsegpt_read.results_coverage_by_source ALTER COLUMN last_year SET (pg_attver=86104734784);
ALTER TABLE ONLY horsegpt_read.results_coverage_by_source ALTER COLUMN refreshed_at SET (pg_attver=86104734784);


--
-- Name: results_coverage; Type: VIEW; Schema: horsegpt_read; Owner: -
--

CREATE VIEW horsegpt_read.results_coverage AS
 WITH s AS (
         SELECT results_coverage_by_source.discipline_id,
            sum(results_coverage_by_source.rows) FILTER (WHERE (results_coverage_by_source.source_db = 'equine_db'::text)) AS equine_db_rows,
            sum(results_coverage_by_source.rows) FILTER (WHERE (results_coverage_by_source.source_db = 'barrel_db'::text)) AS barrel_db_rows,
            sum(results_coverage_by_source.rows) FILTER (WHERE (results_coverage_by_source.source_db = 'roping_db'::text)) AS roping_db_rows,
            sum(results_coverage_by_source.rows) FILTER (WHERE (results_coverage_by_source.source_db = 'prca_db'::text)) AS prca_db_rows,
            sum(results_coverage_by_source.rows) AS total_rows,
            sum(results_coverage_by_source.events) AS events,
            min(results_coverage_by_source.first_year) AS first_year,
            max(results_coverage_by_source.last_year) AS last_year,
            string_agg(((((results_coverage_by_source.source_db || '.'::text) || results_coverage_by_source.source_table) || '='::text) || results_coverage_by_source.rows), '; '::text ORDER BY results_coverage_by_source.source_db, results_coverage_by_source.source_table) AS by_table,
            max(results_coverage_by_source.refreshed_at) AS refreshed_at
           FROM horsegpt_read.results_coverage_by_source
          WHERE (results_coverage_by_source.source_db <> 'rollup'::text)
          GROUP BY results_coverage_by_source.discipline_id
        ), r AS (
         SELECT results_coverage_by_source.discipline_id,
            sum(results_coverage_by_source.rows) AS rows_rollup,
            string_agg(((results_coverage_by_source.source_table || '='::text) || results_coverage_by_source.rows), '; '::text) AS rollup_note
           FROM horsegpt_read.results_coverage_by_source
          WHERE (results_coverage_by_source.source_db = 'rollup'::text)
          GROUP BY results_coverage_by_source.discipline_id
        )
 SELECT d.id AS discipline_id,
    d.name,
    d.family,
    d.parent_id,
    COALESCE(s.equine_db_rows, (0)::numeric) AS equine_db_rows,
    COALESCE(s.barrel_db_rows, (0)::numeric) AS barrel_db_rows,
    COALESCE(s.roping_db_rows, (0)::numeric) AS roping_db_rows,
    COALESCE(s.prca_db_rows, (0)::numeric) AS prca_db_rows,
    COALESCE(s.total_rows, (0)::numeric) AS rows_direct,
    COALESCE(r.rows_rollup, (0)::numeric) AS rows_rollup,
    COALESCE(s.events, (0)::numeric) AS events,
    s.first_year,
    s.last_year,
    (COALESCE(s.total_rows, (0)::numeric) > (0)::numeric) AS has_direct_results,
    ((COALESCE(s.total_rows, (0)::numeric) + COALESCE(r.rows_rollup, (0)::numeric)) > (0)::numeric) AS has_results,
    r.rollup_note,
    s.by_table,
    s.refreshed_at
   FROM ((equine_db.disciplines d
     LEFT JOIN s ON ((s.discipline_id = d.id)))
     LEFT JOIN r ON ((r.discipline_id = d.id)))
  WHERE (((d.status)::text <> 'rejected'::text) AND (d.merged_into IS NULL));


--
-- Name: season_event_rules; Type: TABLE; Schema: horsegpt_read; Owner: -
--

CREATE TABLE horsegpt_read.season_event_rules (
    assoc text NOT NULL,
    match_kind text NOT NULL,
    label_like text NOT NULL,
    month_from integer NOT NULL,
    month_to integer NOT NULL,
    CONSTRAINT season_event_rules_match_kind_check CHECK ((match_kind = ANY (ARRAY['nfr'::text, 'circuit_finals'::text])))
);
ALTER TABLE ONLY horsegpt_read.season_event_rules ALTER COLUMN assoc SET (pg_attver=84926861280);
ALTER TABLE ONLY horsegpt_read.season_event_rules ALTER COLUMN match_kind SET (pg_attver=84926861280);
ALTER TABLE ONLY horsegpt_read.season_event_rules ALTER COLUMN label_like SET (pg_attver=84926861280);
ALTER TABLE ONLY horsegpt_read.season_event_rules ALTER COLUMN month_from SET (pg_attver=84926861280);
ALTER TABLE ONLY horsegpt_read.season_event_rules ALTER COLUMN month_to SET (pg_attver=84926861280);


--
-- Name: season_rules; Type: TABLE; Schema: horsegpt_read; Owner: -
--

CREATE TABLE horsegpt_read.season_rules (
    assoc text NOT NULL,
    season_start_mmdd text NOT NULL,
    nfr_counts_to text NOT NULL,
    circuit_finals_counts_to text DEFAULT 'date'::text NOT NULL,
    count_jackpots boolean DEFAULT false NOT NULL,
    max_counted_rodeos integer,
    source_urls text[] NOT NULL,
    note text,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    exclude_class_regex text,
    unplaced_counts_regex text,
    CONSTRAINT season_rules_nfr_counts_to_check CHECK ((nfr_counts_to = ANY (ARRAY['date'::text, 'ending'::text])))
);
ALTER TABLE ONLY horsegpt_read.season_rules ALTER COLUMN assoc SET (pg_attver=84926816064);
ALTER TABLE ONLY horsegpt_read.season_rules ALTER COLUMN season_start_mmdd SET (pg_attver=84926816064);
ALTER TABLE ONLY horsegpt_read.season_rules ALTER COLUMN nfr_counts_to SET (pg_attver=84926816064);
ALTER TABLE ONLY horsegpt_read.season_rules ALTER COLUMN circuit_finals_counts_to SET (pg_attver=84926816064);
ALTER TABLE ONLY horsegpt_read.season_rules ALTER COLUMN count_jackpots SET (pg_attver=84926816064);
ALTER TABLE ONLY horsegpt_read.season_rules ALTER COLUMN max_counted_rodeos SET (pg_attver=84926816064);
ALTER TABLE ONLY horsegpt_read.season_rules ALTER COLUMN source_urls SET (pg_attver=84926816064);
ALTER TABLE ONLY horsegpt_read.season_rules ALTER COLUMN note SET (pg_attver=84926816064);
ALTER TABLE ONLY horsegpt_read.season_rules ALTER COLUMN updated_at SET (pg_attver=84926816064);
ALTER TABLE ONLY horsegpt_read.season_rules ALTER COLUMN exclude_class_regex SET (pg_attver=85144858696);
ALTER TABLE ONLY horsegpt_read.season_rules ALTER COLUMN unplaced_counts_regex SET (pg_attver=85339012792);


--
-- Name: COLUMN season_rules.exclude_class_regex; Type: COMMENT; Schema: horsegpt_read; Owner: -
--

COMMENT ON COLUMN horsegpt_read.season_rules.exclude_class_regex IS 'Case-insensitive regex on class_name: classes at a sanctioned rodeo whose money does not count toward world standings.';


--
-- Name: stallion_enrollments; Type: TABLE; Schema: roping_db; Owner: -
--

CREATE TABLE roping_db.stallion_enrollments (
    program_slug text,
    program text,
    year text,
    stallion text,
    status text,
    notes text,
    source_url text
);
ALTER TABLE ONLY roping_db.stallion_enrollments ALTER COLUMN program_slug SET (pg_attver=67795636952);
ALTER TABLE ONLY roping_db.stallion_enrollments ALTER COLUMN program SET (pg_attver=67795636952);
ALTER TABLE ONLY roping_db.stallion_enrollments ALTER COLUMN year SET (pg_attver=67795636952);
ALTER TABLE ONLY roping_db.stallion_enrollments ALTER COLUMN stallion SET (pg_attver=67795636952);
ALTER TABLE ONLY roping_db.stallion_enrollments ALTER COLUMN status SET (pg_attver=67795636952);
ALTER TABLE ONLY roping_db.stallion_enrollments ALTER COLUMN notes SET (pg_attver=67795636952);
ALTER TABLE ONLY roping_db.stallion_enrollments ALTER COLUMN source_url SET (pg_attver=67795636952);


--
-- Name: w4_enrollments; Type: MATERIALIZED VIEW; Schema: horsegpt_read; Owner: -
--

CREATE MATERIALIZED VIEW horsegpt_read.w4_enrollments AS
 WITH slugs AS (
         SELECT DISTINCT ON ((lower(incentive_stallion_enrollments.program))) lower(incentive_stallion_enrollments.program) AS pkey,
            incentive_stallion_enrollments.program_slug
           FROM barrel_db.incentive_stallion_enrollments
          WHERE (incentive_stallion_enrollments.program_slug IS NOT NULL)
          ORDER BY (lower(incentive_stallion_enrollments.program)), incentive_stallion_enrollments.program_slug
        ), u AS (
         SELECT e.program_slug,
            e.program,
            e.year,
            e.stallion,
            e.status,
            e.source_url,
            'barrel'::text AS src
           FROM barrel_db.incentive_stallion_enrollments e
        UNION ALL
         SELECT COALESCE(s.program_slug, TRIM(BOTH '_'::text FROM regexp_replace(lower(e.program), '[^a-z0-9]+'::text, '_'::text, 'g'::text))) AS "coalesce",
            e.program,
            e.year,
            e.stallion,
            e.status,
            e.source_url,
            'barrel'::text
           FROM (barrel_db.stallion_incentive_enrollment e
             LEFT JOIN slugs s ON ((s.pkey = lower(e.program))))
        UNION ALL
         SELECT e.program_slug,
            e.program,
            e.year,
            e.stallion,
            e.status,
            e.source_url,
            'roping'::text
           FROM roping_db.stallion_enrollments e
        )
 SELECT row_number() OVER () AS rid,
    program_slug,
    program,
    year,
    horsegpt_read.w4_yr(year) AS yr,
    btrim(stallion) AS stallion,
    upper(btrim(stallion)) AS skey,
    "left"(status, 120) AS status,
    "left"(source_url, 300) AS source_url,
    src
   FROM u
  WHERE ((NULLIF(btrim(stallion), ''::text) IS NOT NULL) AND (program_slug IS NOT NULL))
  WITH NO DATA;
ALTER TABLE ONLY horsegpt_read.w4_enrollments ALTER COLUMN rid SET (pg_attver=83820833264);
ALTER TABLE ONLY horsegpt_read.w4_enrollments ALTER COLUMN program_slug SET (pg_attver=83820833264);
ALTER TABLE ONLY horsegpt_read.w4_enrollments ALTER COLUMN program SET (pg_attver=83820833264);
ALTER TABLE ONLY horsegpt_read.w4_enrollments ALTER COLUMN year SET (pg_attver=83820833264);
ALTER TABLE ONLY horsegpt_read.w4_enrollments ALTER COLUMN yr SET (pg_attver=83820833264);
ALTER TABLE ONLY horsegpt_read.w4_enrollments ALTER COLUMN stallion SET (pg_attver=83820833264);
ALTER TABLE ONLY horsegpt_read.w4_enrollments ALTER COLUMN skey SET (pg_attver=83820833264);
ALTER TABLE ONLY horsegpt_read.w4_enrollments ALTER COLUMN status SET (pg_attver=83820833264);
ALTER TABLE ONLY horsegpt_read.w4_enrollments ALTER COLUMN source_url SET (pg_attver=83820833264);
ALTER TABLE ONLY horsegpt_read.w4_enrollments ALTER COLUMN src SET (pg_attver=83820833264);


--
-- Name: nominated_foals; Type: TABLE; Schema: roping_db; Owner: -
--

CREATE TABLE roping_db.nominated_foals (
    program_slug text,
    program text,
    year text,
    horse text,
    horse_name text,
    horse_norm text,
    sire text,
    dam text,
    sex text,
    horse_dob text,
    registration text,
    source_url text
);
ALTER TABLE ONLY roping_db.nominated_foals ALTER COLUMN program_slug SET (pg_attver=67798309656);
ALTER TABLE ONLY roping_db.nominated_foals ALTER COLUMN program SET (pg_attver=67798309656);
ALTER TABLE ONLY roping_db.nominated_foals ALTER COLUMN year SET (pg_attver=67798309656);
ALTER TABLE ONLY roping_db.nominated_foals ALTER COLUMN horse SET (pg_attver=67798309656);
ALTER TABLE ONLY roping_db.nominated_foals ALTER COLUMN horse_name SET (pg_attver=67798309656);
ALTER TABLE ONLY roping_db.nominated_foals ALTER COLUMN horse_norm SET (pg_attver=67798309656);
ALTER TABLE ONLY roping_db.nominated_foals ALTER COLUMN sire SET (pg_attver=67798309656);
ALTER TABLE ONLY roping_db.nominated_foals ALTER COLUMN dam SET (pg_attver=67798309656);
ALTER TABLE ONLY roping_db.nominated_foals ALTER COLUMN sex SET (pg_attver=67798309656);
ALTER TABLE ONLY roping_db.nominated_foals ALTER COLUMN horse_dob SET (pg_attver=67798309656);
ALTER TABLE ONLY roping_db.nominated_foals ALTER COLUMN registration SET (pg_attver=67798309656);
ALTER TABLE ONLY roping_db.nominated_foals ALTER COLUMN source_url SET (pg_attver=67798309656);


--
-- Name: w4_foals; Type: MATERIALIZED VIEW; Schema: horsegpt_read; Owner: -
--

CREATE MATERIALIZED VIEW horsegpt_read.w4_foals AS
 SELECT row_number() OVER () AS rid,
    program_slug,
    program,
    year,
    horse,
    hkey,
    sire_key,
    sire,
    horse_dob,
    source_url
   FROM ( SELECT f.program_slug,
            f.program,
            f.year,
            COALESCE(NULLIF(btrim(f.horse_name), ''::text), btrim(f.horse)) AS horse,
            COALESCE(f.horse_norm, lower(btrim(COALESCE(f.horse_name, f.horse)))) AS hkey,
            upper(btrim(f.sire)) AS sire_key,
            btrim(f.sire) AS sire,
            f.horse_dob,
            "left"(f.source_url, 300) AS source_url
           FROM barrel_db.incentive_foals f
        UNION ALL
         SELECT f.program_slug,
            f.program,
            f.year,
            COALESCE(NULLIF(btrim(f.horse_name), ''::text), btrim(f.horse)) AS "coalesce",
            COALESCE(f.horse_norm, lower(btrim(COALESCE(f.horse_name, f.horse)))) AS "coalesce",
            upper(btrim(f.sire)) AS upper,
            btrim(f.sire) AS btrim,
            f.horse_dob,
            "left"(f.source_url, 300) AS "left"
           FROM roping_db.nominated_foals f) x
  WITH NO DATA;
ALTER TABLE ONLY horsegpt_read.w4_foals ALTER COLUMN rid SET (pg_attver=83836743232);
ALTER TABLE ONLY horsegpt_read.w4_foals ALTER COLUMN program_slug SET (pg_attver=83836743232);
ALTER TABLE ONLY horsegpt_read.w4_foals ALTER COLUMN program SET (pg_attver=83836743232);
ALTER TABLE ONLY horsegpt_read.w4_foals ALTER COLUMN year SET (pg_attver=83836743232);
ALTER TABLE ONLY horsegpt_read.w4_foals ALTER COLUMN horse SET (pg_attver=83836743232);
ALTER TABLE ONLY horsegpt_read.w4_foals ALTER COLUMN hkey SET (pg_attver=83836743232);
ALTER TABLE ONLY horsegpt_read.w4_foals ALTER COLUMN sire_key SET (pg_attver=83836743232);
ALTER TABLE ONLY horsegpt_read.w4_foals ALTER COLUMN sire SET (pg_attver=83836743232);
ALTER TABLE ONLY horsegpt_read.w4_foals ALTER COLUMN horse_dob SET (pg_attver=83836743232);
ALTER TABLE ONLY horsegpt_read.w4_foals ALTER COLUMN source_url SET (pg_attver=83836743232);


--
-- Name: incentive_payouts; Type: TABLE; Schema: roping_db; Owner: -
--

CREATE TABLE roping_db.incentive_payouts (
    program_slug text,
    program text,
    year text,
    event text,
    class_or_division text,
    place text,
    horse text,
    rider text,
    sire text,
    dam text,
    owner text,
    time_or_score text,
    payout_usd text,
    notes text,
    source_url text,
    payout_num numeric
);
ALTER TABLE ONLY roping_db.incentive_payouts ALTER COLUMN program_slug SET (pg_attver=67785074272);
ALTER TABLE ONLY roping_db.incentive_payouts ALTER COLUMN program SET (pg_attver=67785074272);
ALTER TABLE ONLY roping_db.incentive_payouts ALTER COLUMN year SET (pg_attver=67785074272);
ALTER TABLE ONLY roping_db.incentive_payouts ALTER COLUMN event SET (pg_attver=67785074272);
ALTER TABLE ONLY roping_db.incentive_payouts ALTER COLUMN class_or_division SET (pg_attver=67785074272);
ALTER TABLE ONLY roping_db.incentive_payouts ALTER COLUMN place SET (pg_attver=67785074272);
ALTER TABLE ONLY roping_db.incentive_payouts ALTER COLUMN horse SET (pg_attver=67785074272);
ALTER TABLE ONLY roping_db.incentive_payouts ALTER COLUMN rider SET (pg_attver=67785074272);
ALTER TABLE ONLY roping_db.incentive_payouts ALTER COLUMN sire SET (pg_attver=67785074272);
ALTER TABLE ONLY roping_db.incentive_payouts ALTER COLUMN dam SET (pg_attver=67785074272);
ALTER TABLE ONLY roping_db.incentive_payouts ALTER COLUMN owner SET (pg_attver=67785074272);
ALTER TABLE ONLY roping_db.incentive_payouts ALTER COLUMN time_or_score SET (pg_attver=67785074272);
ALTER TABLE ONLY roping_db.incentive_payouts ALTER COLUMN payout_usd SET (pg_attver=67785074272);
ALTER TABLE ONLY roping_db.incentive_payouts ALTER COLUMN notes SET (pg_attver=67785074272);
ALTER TABLE ONLY roping_db.incentive_payouts ALTER COLUMN source_url SET (pg_attver=67785074272);
ALTER TABLE ONLY roping_db.incentive_payouts ALTER COLUMN payout_num SET (pg_attver=67785074272);


--
-- Name: w4_payouts; Type: MATERIALIZED VIEW; Schema: horsegpt_read; Owner: -
--

CREATE MATERIALIZED VIEW horsegpt_read.w4_payouts AS
 SELECT row_number() OVER () AS rid,
    program_slug,
    year,
    event,
    class_or_division,
    place,
    hkey,
    sire_key,
    has_rider,
    rider_key,
    payout_num
   FROM ( SELECT DISTINCT p.program_slug,
            p.year,
            p.event,
            p.class_or_division,
            p.place,
            upper(btrim(p.horse)) AS hkey,
            upper(btrim(p.sire)) AS sire_key,
            (p.rider IS NOT NULL) AS has_rider,
            COALESCE(p.rider, ''::text) AS rider_key,
            p.payout_num
           FROM ( SELECT incentive_payouts_clean.program_slug,
                    incentive_payouts_clean.year,
                    incentive_payouts_clean.event,
                    incentive_payouts_clean.class_or_division,
                    incentive_payouts_clean.place,
                    incentive_payouts_clean.horse,
                    incentive_payouts_clean.sire,
                    incentive_payouts_clean.rider,
                    incentive_payouts_clean.payout_num
                   FROM barrel_db.incentive_payouts_clean
                UNION ALL
                 SELECT incentive_payouts.program_slug,
                    incentive_payouts.year,
                    incentive_payouts.event,
                    incentive_payouts.class_or_division,
                    incentive_payouts.place,
                    incentive_payouts.horse,
                    incentive_payouts.sire,
                    incentive_payouts.rider,
                    incentive_payouts.payout_num
                   FROM roping_db.incentive_payouts
                  WHERE ((COALESCE(incentive_payouts.notes, ''::text) !~* 'table type: (standings/stats|payoff summary)'::text) AND (COALESCE(incentive_payouts.notes, ''::text) !~ '\mTOTAL\M'::text))) p) x
  WITH NO DATA;
ALTER TABLE ONLY horsegpt_read.w4_payouts ALTER COLUMN rid SET (pg_attver=83897615040);
ALTER TABLE ONLY horsegpt_read.w4_payouts ALTER COLUMN program_slug SET (pg_attver=83897615040);
ALTER TABLE ONLY horsegpt_read.w4_payouts ALTER COLUMN year SET (pg_attver=83897615040);
ALTER TABLE ONLY horsegpt_read.w4_payouts ALTER COLUMN event SET (pg_attver=83897615040);
ALTER TABLE ONLY horsegpt_read.w4_payouts ALTER COLUMN class_or_division SET (pg_attver=83897615040);
ALTER TABLE ONLY horsegpt_read.w4_payouts ALTER COLUMN place SET (pg_attver=83897615040);
ALTER TABLE ONLY horsegpt_read.w4_payouts ALTER COLUMN hkey SET (pg_attver=83897615040);
ALTER TABLE ONLY horsegpt_read.w4_payouts ALTER COLUMN sire_key SET (pg_attver=83897615040);
ALTER TABLE ONLY horsegpt_read.w4_payouts ALTER COLUMN has_rider SET (pg_attver=83897615040);
ALTER TABLE ONLY horsegpt_read.w4_payouts ALTER COLUMN rider_key SET (pg_attver=83897615040);
ALTER TABLE ONLY horsegpt_read.w4_payouts ALTER COLUMN payout_num SET (pg_attver=83897615040);


--
-- Name: w4_program_discipline; Type: MATERIALIZED VIEW; Schema: horsegpt_read; Owner: -
--

CREATE MATERIALIZED VIEW horsegpt_read.w4_program_discipline AS
 SELECT program_slug,
        CASE
            WHEN (bool_or((src = 'barrel'::text)) AND bool_or((src = 'roping'::text))) THEN 'both'::text
            WHEN bool_or((src = 'roping'::text)) THEN 'roping'::text
            ELSE 'barrel'::text
        END AS discipline
   FROM horsegpt_read.w4_enrollments
  GROUP BY program_slug
  WITH NO DATA;
ALTER TABLE ONLY horsegpt_read.w4_program_discipline ALTER COLUMN program_slug SET (pg_attver=83836502664);
ALTER TABLE ONLY horsegpt_read.w4_program_discipline ALTER COLUMN discipline SET (pg_attver=83836502664);


--
-- Name: w4_program_stats; Type: MATERIALIZED VIEW; Schema: horsegpt_read; Owner: -
--

CREATE MATERIALIZED VIEW horsegpt_read.w4_program_stats AS
 WITH en AS (
         SELECT e.program_slug,
            mode() WITHIN GROUP (ORDER BY ("substring"(e.source_url, '^(https://[^/]+)'::text))) AS site
           FROM horsegpt_read.w4_enrollments e
          WHERE ((e.source_url IS NULL) OR (e.source_url !~* '^https://(docs\.google|drive\.google|web\.archive|www\.facebook|facebook)'::text))
          GROUP BY e.program_slug
        ), en_all AS (
         SELECT e.program_slug,
            mode() WITHIN GROUP (ORDER BY e.program) AS program,
            (count(DISTINCT e.skey))::integer AS sc,
            min(e.yr) AS y0,
            max(e.yr) AS y1
           FROM horsegpt_read.w4_enrollments e
          GROUP BY e.program_slug
        ), fo AS (
         SELECT f.program_slug,
            (count(DISTINCT f.hkey))::integer AS n
           FROM horsegpt_read.w4_foals f
          GROUP BY f.program_slug
        ), pa AS (
         SELECT p.program_slug,
            sum(p.payout_num) AS t
           FROM horsegpt_read.w4_payouts p
          GROUP BY p.program_slug
        )
 SELECT a.program_slug,
    a.program,
    d.discipline,
    a.sc AS stallion_count,
    COALESCE(fo.n, 0) AS foal_count,
    pa.t AS payout_total,
    (a.y0)::text AS first_year,
    (a.y1)::text AS last_year,
    en.site AS website
   FROM ((((en_all a
     JOIN horsegpt_read.w4_program_discipline d ON ((d.program_slug = a.program_slug)))
     LEFT JOIN en ON ((en.program_slug = a.program_slug)))
     LEFT JOIN fo ON ((fo.program_slug = a.program_slug)))
     LEFT JOIN pa ON ((pa.program_slug = a.program_slug)))
  WITH NO DATA;
ALTER TABLE ONLY horsegpt_read.w4_program_stats ALTER COLUMN program_slug SET (pg_attver=83978727096);
ALTER TABLE ONLY horsegpt_read.w4_program_stats ALTER COLUMN program SET (pg_attver=83978727096);
ALTER TABLE ONLY horsegpt_read.w4_program_stats ALTER COLUMN discipline SET (pg_attver=83978727096);
ALTER TABLE ONLY horsegpt_read.w4_program_stats ALTER COLUMN stallion_count SET (pg_attver=83978727096);
ALTER TABLE ONLY horsegpt_read.w4_program_stats ALTER COLUMN foal_count SET (pg_attver=83978727096);
ALTER TABLE ONLY horsegpt_read.w4_program_stats ALTER COLUMN payout_total SET (pg_attver=83978727096);
ALTER TABLE ONLY horsegpt_read.w4_program_stats ALTER COLUMN first_year SET (pg_attver=83978727096);
ALTER TABLE ONLY horsegpt_read.w4_program_stats ALTER COLUMN last_year SET (pg_attver=83978727096);
ALTER TABLE ONLY horsegpt_read.w4_program_stats ALTER COLUMN website SET (pg_attver=83978727096);


--
-- Name: w4_sales; Type: VIEW; Schema: horsegpt_read; Owner: -
--

CREATE VIEW horsegpt_read.w4_sales AS
 SELECT source_id AS id,
    hip,
    horse,
    sire,
    dam,
    sex,
    foal_date,
        CASE
            WHEN (horsegpt_read.w4_money(price) > (0)::numeric) THEN horsegpt_read.w4_money(price)
            ELSE NULL::numeric
        END AS price,
    COALESCE(currency, 'USD'::text) AS currency,
    sale_name,
    sale_date,
    sale_location,
    lower(result_status) AS result_status,
    in_foal_to,
        CASE
            WHEN (last_service_date ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}'::text) THEN "left"(last_service_date, 10)
            ELSE last_service_date
        END AS last_service_date,
    source_platform,
    "left"(source_url, 300) AS source_url,
    horsegpt_read.w4_yr(sale_date) AS yr
   FROM ( SELECT sale_results.source_id,
            sale_results.hip,
            sale_results.horse,
            sale_results.sire,
            sale_results.dam,
            sale_results.sex,
            sale_results.foal_date,
            sale_results.price,
            sale_results.currency,
            sale_results.sale_name,
            sale_results.sale_date,
            sale_results.sale_location,
            sale_results.result_status,
            sale_results.in_foal_to,
            sale_results.last_service_date,
            sale_results.source_platform,
            sale_results.source_url,
            sale_results.is_aggregate
           FROM barrel_db.sale_results
        UNION ALL
         SELECT sale_results_fasigtipton.source_id,
            sale_results_fasigtipton.hip,
            sale_results_fasigtipton.horse,
            sale_results_fasigtipton.sire,
            sale_results_fasigtipton.dam,
            sale_results_fasigtipton.sex,
            sale_results_fasigtipton.foal_date,
            sale_results_fasigtipton.price,
            sale_results_fasigtipton.currency,
            sale_results_fasigtipton.sale_name,
            sale_results_fasigtipton.sale_date,
            sale_results_fasigtipton.sale_location,
            sale_results_fasigtipton.result_status,
            sale_results_fasigtipton.in_foal_to,
            sale_results_fasigtipton.last_service_date,
            sale_results_fasigtipton.source_platform,
            sale_results_fasigtipton.source_url,
            sale_results_fasigtipton.is_aggregate
           FROM barrel_db.sale_results_fasigtipton
        UNION ALL
         SELECT sale_results_keeneland.source_id,
            sale_results_keeneland.hip,
            sale_results_keeneland.horse,
            sale_results_keeneland.sire,
            sale_results_keeneland.dam,
            sale_results_keeneland.sex,
            sale_results_keeneland.foal_date,
            sale_results_keeneland.price,
            sale_results_keeneland.currency,
            sale_results_keeneland.sale_name,
            sale_results_keeneland.sale_date,
            sale_results_keeneland.sale_location,
            sale_results_keeneland.result_status,
            sale_results_keeneland.in_foal_to,
            sale_results_keeneland.last_service_date,
            sale_results_keeneland.source_platform,
            sale_results_keeneland.source_url,
            sale_results_keeneland.is_aggregate
           FROM barrel_db.sale_results_keeneland) s
  WHERE (COALESCE(is_aggregate, 'false'::text) <> 'true'::text);


--
-- Name: w4_sale_catalogs; Type: MATERIALIZED VIEW; Schema: horsegpt_read; Owner: -
--

CREATE MATERIALIZED VIEW horsegpt_read.w4_sale_catalogs AS
 SELECT row_number() OVER () AS rid,
    sale_name,
    sale_date,
    sale_location,
    source_platform,
    yr,
    lots,
    sold,
    rno,
    median_price,
    top_price,
    currency
   FROM ( SELECT s.sale_name,
            min(s.sale_date) AS sale_date,
            max(s.sale_location) AS sale_location,
            s.source_platform,
            s.yr,
            (count(*))::integer AS lots,
            (count(*) FILTER (WHERE (s.result_status = 'sold'::text)))::integer AS sold,
            (count(*) FILTER (WHERE (s.result_status = ANY (ARRAY['rna'::text, 'repurchase'::text]))))::integer AS rno,
            (percentile_cont((0.5)::double precision) WITHIN GROUP (ORDER BY ((s.price)::double precision)) FILTER (WHERE (s.result_status = 'sold'::text)))::numeric AS median_price,
            max(s.price) FILTER (WHERE (s.result_status = 'sold'::text)) AS top_price,
            max(s.currency) AS currency
           FROM horsegpt_read.w4_sales s
          WHERE (s.sale_name IS NOT NULL)
          GROUP BY s.sale_name, s.source_platform, s.yr) x
  WITH NO DATA;
ALTER TABLE ONLY horsegpt_read.w4_sale_catalogs ALTER COLUMN rid SET (pg_attver=84041860616);
ALTER TABLE ONLY horsegpt_read.w4_sale_catalogs ALTER COLUMN sale_name SET (pg_attver=84041860616);
ALTER TABLE ONLY horsegpt_read.w4_sale_catalogs ALTER COLUMN sale_date SET (pg_attver=84041860616);
ALTER TABLE ONLY horsegpt_read.w4_sale_catalogs ALTER COLUMN sale_location SET (pg_attver=84041860616);
ALTER TABLE ONLY horsegpt_read.w4_sale_catalogs ALTER COLUMN source_platform SET (pg_attver=84041860616);
ALTER TABLE ONLY horsegpt_read.w4_sale_catalogs ALTER COLUMN yr SET (pg_attver=84041860616);
ALTER TABLE ONLY horsegpt_read.w4_sale_catalogs ALTER COLUMN lots SET (pg_attver=84041860616);
ALTER TABLE ONLY horsegpt_read.w4_sale_catalogs ALTER COLUMN sold SET (pg_attver=84041860616);
ALTER TABLE ONLY horsegpt_read.w4_sale_catalogs ALTER COLUMN rno SET (pg_attver=84041860616);
ALTER TABLE ONLY horsegpt_read.w4_sale_catalogs ALTER COLUMN median_price SET (pg_attver=84041860616);
ALTER TABLE ONLY horsegpt_read.w4_sale_catalogs ALTER COLUMN top_price SET (pg_attver=84041860616);
ALTER TABLE ONLY horsegpt_read.w4_sale_catalogs ALTER COLUMN currency SET (pg_attver=84041860616);


--
-- Name: wpra_season_money; Type: TABLE; Schema: horsegpt_read; Owner: -
--

CREATE TABLE horsegpt_read.wpra_season_money (
    season integer NOT NULL,
    rider_norm text NOT NULL,
    rider text,
    money numeric,
    results bigint,
    official_rank integer,
    official_money numeric
);
ALTER TABLE ONLY horsegpt_read.wpra_season_money ALTER COLUMN season SET (pg_attver=85339082048);
ALTER TABLE ONLY horsegpt_read.wpra_season_money ALTER COLUMN rider_norm SET (pg_attver=85339082048);
ALTER TABLE ONLY horsegpt_read.wpra_season_money ALTER COLUMN rider SET (pg_attver=85339082048);
ALTER TABLE ONLY horsegpt_read.wpra_season_money ALTER COLUMN money SET (pg_attver=85339082048);
ALTER TABLE ONLY horsegpt_read.wpra_season_money ALTER COLUMN results SET (pg_attver=85339082048);
ALTER TABLE ONLY horsegpt_read.wpra_season_money ALTER COLUMN official_rank SET (pg_attver=85339082048);
ALTER TABLE ONLY horsegpt_read.wpra_season_money ALTER COLUMN official_money SET (pg_attver=85339082048);


--
-- Name: api_contestants; Type: TABLE; Schema: prca_db; Owner: -
--

CREATE TABLE prca_db.api_contestants (
    source_id text NOT NULL,
    contestant_id text,
    contestant_name text,
    hometown text,
    confidence text,
    source_url text,
    source_platform text,
    scraped_at text
);
ALTER TABLE ONLY prca_db.api_contestants ALTER COLUMN source_id SET (pg_attver=67820105552);
ALTER TABLE ONLY prca_db.api_contestants ALTER COLUMN contestant_id SET (pg_attver=67820105552);
ALTER TABLE ONLY prca_db.api_contestants ALTER COLUMN contestant_name SET (pg_attver=67820105552);
ALTER TABLE ONLY prca_db.api_contestants ALTER COLUMN hometown SET (pg_attver=67820105552);
ALTER TABLE ONLY prca_db.api_contestants ALTER COLUMN confidence SET (pg_attver=67820105552);
ALTER TABLE ONLY prca_db.api_contestants ALTER COLUMN source_url SET (pg_attver=67820105552);
ALTER TABLE ONLY prca_db.api_contestants ALTER COLUMN source_platform SET (pg_attver=67820105552);
ALTER TABLE ONLY prca_db.api_contestants ALTER COLUMN scraped_at SET (pg_attver=67820105552);


--
-- Name: api_daysheets; Type: TABLE; Schema: prca_db; Owner: -
--

CREATE TABLE prca_db.api_daysheets (
    source_id text NOT NULL,
    rodeo_id text,
    season_year integer,
    session_datetime text,
    session_label text,
    event_name text,
    event_type text,
    contestant_id text,
    contestant_name text,
    hometown text,
    go_position text,
    sequence_number text,
    go_round text,
    has_turnout text,
    event_entry_id text,
    performance text,
    stock_name text,
    contractor_initials text,
    confidence text,
    source_url text,
    source_platform text,
    scraped_at text
);
ALTER TABLE ONLY prca_db.api_daysheets ALTER COLUMN source_id SET (pg_attver=67820124944);
ALTER TABLE ONLY prca_db.api_daysheets ALTER COLUMN rodeo_id SET (pg_attver=67820124944);
ALTER TABLE ONLY prca_db.api_daysheets ALTER COLUMN season_year SET (pg_attver=67820124944);
ALTER TABLE ONLY prca_db.api_daysheets ALTER COLUMN session_datetime SET (pg_attver=67820124944);
ALTER TABLE ONLY prca_db.api_daysheets ALTER COLUMN session_label SET (pg_attver=67820124944);
ALTER TABLE ONLY prca_db.api_daysheets ALTER COLUMN event_name SET (pg_attver=67820124944);
ALTER TABLE ONLY prca_db.api_daysheets ALTER COLUMN event_type SET (pg_attver=67820124944);
ALTER TABLE ONLY prca_db.api_daysheets ALTER COLUMN contestant_id SET (pg_attver=67820124944);
ALTER TABLE ONLY prca_db.api_daysheets ALTER COLUMN contestant_name SET (pg_attver=67820124944);
ALTER TABLE ONLY prca_db.api_daysheets ALTER COLUMN hometown SET (pg_attver=67820124944);
ALTER TABLE ONLY prca_db.api_daysheets ALTER COLUMN go_position SET (pg_attver=67820124944);
ALTER TABLE ONLY prca_db.api_daysheets ALTER COLUMN sequence_number SET (pg_attver=67820124944);
ALTER TABLE ONLY prca_db.api_daysheets ALTER COLUMN go_round SET (pg_attver=67820124944);
ALTER TABLE ONLY prca_db.api_daysheets ALTER COLUMN has_turnout SET (pg_attver=67820124944);
ALTER TABLE ONLY prca_db.api_daysheets ALTER COLUMN event_entry_id SET (pg_attver=67820124944);
ALTER TABLE ONLY prca_db.api_daysheets ALTER COLUMN performance SET (pg_attver=67820124944);
ALTER TABLE ONLY prca_db.api_daysheets ALTER COLUMN stock_name SET (pg_attver=67820124944);
ALTER TABLE ONLY prca_db.api_daysheets ALTER COLUMN contractor_initials SET (pg_attver=67820124944);
ALTER TABLE ONLY prca_db.api_daysheets ALTER COLUMN confidence SET (pg_attver=67820124944);
ALTER TABLE ONLY prca_db.api_daysheets ALTER COLUMN source_url SET (pg_attver=67820124944);
ALTER TABLE ONLY prca_db.api_daysheets ALTER COLUMN source_platform SET (pg_attver=67820124944);
ALTER TABLE ONLY prca_db.api_daysheets ALTER COLUMN scraped_at SET (pg_attver=67820124944);


--
-- Name: api_performances; Type: TABLE; Schema: prca_db; Owner: -
--

CREATE TABLE prca_db.api_performances (
    source_id text NOT NULL,
    rodeo_id text,
    season_year integer,
    performance_name text,
    start_date text,
    confidence text,
    source_url text,
    source_platform text,
    scraped_at text
);
ALTER TABLE ONLY prca_db.api_performances ALTER COLUMN source_id SET (pg_attver=67820151504);
ALTER TABLE ONLY prca_db.api_performances ALTER COLUMN rodeo_id SET (pg_attver=67820151504);
ALTER TABLE ONLY prca_db.api_performances ALTER COLUMN season_year SET (pg_attver=67820151504);
ALTER TABLE ONLY prca_db.api_performances ALTER COLUMN performance_name SET (pg_attver=67820151504);
ALTER TABLE ONLY prca_db.api_performances ALTER COLUMN start_date SET (pg_attver=67820151504);
ALTER TABLE ONLY prca_db.api_performances ALTER COLUMN confidence SET (pg_attver=67820151504);
ALTER TABLE ONLY prca_db.api_performances ALTER COLUMN source_url SET (pg_attver=67820151504);
ALTER TABLE ONLY prca_db.api_performances ALTER COLUMN source_platform SET (pg_attver=67820151504);
ALTER TABLE ONLY prca_db.api_performances ALTER COLUMN scraped_at SET (pg_attver=67820151504);


--
-- Name: api_results; Type: TABLE; Schema: prca_db; Owner: -
--

CREATE TABLE prca_db.api_results (
    source_id text NOT NULL,
    rodeo_id text,
    season_year integer,
    rodeo_name text,
    city text,
    state text,
    venue text,
    event_type text,
    go_round text,
    go_label text,
    place text,
    "time" numeric,
    score numeric,
    payoff numeric,
    ride_timestamp text,
    contestant_id text,
    contestant_name text,
    hometown text,
    stock_id text,
    stock_name text,
    contractor_name text,
    team_id text,
    confidence text,
    source_url text,
    source_platform text,
    scraped_at text
);
ALTER TABLE ONLY prca_db.api_results ALTER COLUMN source_id SET (pg_attver=67820056112);
ALTER TABLE ONLY prca_db.api_results ALTER COLUMN rodeo_id SET (pg_attver=67820056112);
ALTER TABLE ONLY prca_db.api_results ALTER COLUMN season_year SET (pg_attver=67820056112);
ALTER TABLE ONLY prca_db.api_results ALTER COLUMN rodeo_name SET (pg_attver=67820056112);
ALTER TABLE ONLY prca_db.api_results ALTER COLUMN city SET (pg_attver=67820056112);
ALTER TABLE ONLY prca_db.api_results ALTER COLUMN state SET (pg_attver=67820056112);
ALTER TABLE ONLY prca_db.api_results ALTER COLUMN venue SET (pg_attver=67820056112);
ALTER TABLE ONLY prca_db.api_results ALTER COLUMN event_type SET (pg_attver=67820056112);
ALTER TABLE ONLY prca_db.api_results ALTER COLUMN go_round SET (pg_attver=67820056112);
ALTER TABLE ONLY prca_db.api_results ALTER COLUMN go_label SET (pg_attver=67820056112);
ALTER TABLE ONLY prca_db.api_results ALTER COLUMN place SET (pg_attver=67820056112);
ALTER TABLE ONLY prca_db.api_results ALTER COLUMN "time" SET (pg_attver=67820056112);
ALTER TABLE ONLY prca_db.api_results ALTER COLUMN score SET (pg_attver=67820056112);
ALTER TABLE ONLY prca_db.api_results ALTER COLUMN payoff SET (pg_attver=67820056112);
ALTER TABLE ONLY prca_db.api_results ALTER COLUMN ride_timestamp SET (pg_attver=67820056112);
ALTER TABLE ONLY prca_db.api_results ALTER COLUMN contestant_id SET (pg_attver=67820056112);
ALTER TABLE ONLY prca_db.api_results ALTER COLUMN contestant_name SET (pg_attver=67820056112);
ALTER TABLE ONLY prca_db.api_results ALTER COLUMN hometown SET (pg_attver=67820056112);
ALTER TABLE ONLY prca_db.api_results ALTER COLUMN stock_id SET (pg_attver=67820056112);
ALTER TABLE ONLY prca_db.api_results ALTER COLUMN stock_name SET (pg_attver=67820056112);
ALTER TABLE ONLY prca_db.api_results ALTER COLUMN contractor_name SET (pg_attver=67820056112);
ALTER TABLE ONLY prca_db.api_results ALTER COLUMN team_id SET (pg_attver=67820056112);
ALTER TABLE ONLY prca_db.api_results ALTER COLUMN confidence SET (pg_attver=67820056112);
ALTER TABLE ONLY prca_db.api_results ALTER COLUMN source_url SET (pg_attver=67820056112);
ALTER TABLE ONLY prca_db.api_results ALTER COLUMN source_platform SET (pg_attver=67820056112);
ALTER TABLE ONLY prca_db.api_results ALTER COLUMN scraped_at SET (pg_attver=67820056112);


--
-- Name: api_rodeos; Type: TABLE; Schema: prca_db; Owner: -
--

CREATE TABLE prca_db.api_rodeos (
    source_id text NOT NULL,
    rodeo_id text,
    rodeo_number text,
    season_year integer,
    name text,
    city text,
    state text,
    start_date text,
    end_date text,
    payout numeric,
    circuit_id text,
    venue text,
    has_daysheets text,
    in_progress text,
    website text,
    event_types text,
    performances_count text,
    pull_results text,
    pull_daysheet text,
    pull_rodeo text,
    confidence text,
    source_url text,
    source_platform text,
    scraped_at text
);
ALTER TABLE ONLY prca_db.api_rodeos ALTER COLUMN source_id SET (pg_attver=67820022560);
ALTER TABLE ONLY prca_db.api_rodeos ALTER COLUMN rodeo_id SET (pg_attver=67820022560);
ALTER TABLE ONLY prca_db.api_rodeos ALTER COLUMN rodeo_number SET (pg_attver=67820022560);
ALTER TABLE ONLY prca_db.api_rodeos ALTER COLUMN season_year SET (pg_attver=67820022560);
ALTER TABLE ONLY prca_db.api_rodeos ALTER COLUMN name SET (pg_attver=67820022560);
ALTER TABLE ONLY prca_db.api_rodeos ALTER COLUMN city SET (pg_attver=67820022560);
ALTER TABLE ONLY prca_db.api_rodeos ALTER COLUMN state SET (pg_attver=67820022560);
ALTER TABLE ONLY prca_db.api_rodeos ALTER COLUMN start_date SET (pg_attver=67820022560);
ALTER TABLE ONLY prca_db.api_rodeos ALTER COLUMN end_date SET (pg_attver=67820022560);
ALTER TABLE ONLY prca_db.api_rodeos ALTER COLUMN payout SET (pg_attver=67820022560);
ALTER TABLE ONLY prca_db.api_rodeos ALTER COLUMN circuit_id SET (pg_attver=67820022560);
ALTER TABLE ONLY prca_db.api_rodeos ALTER COLUMN venue SET (pg_attver=67820022560);
ALTER TABLE ONLY prca_db.api_rodeos ALTER COLUMN has_daysheets SET (pg_attver=67820022560);
ALTER TABLE ONLY prca_db.api_rodeos ALTER COLUMN in_progress SET (pg_attver=67820022560);
ALTER TABLE ONLY prca_db.api_rodeos ALTER COLUMN website SET (pg_attver=67820022560);
ALTER TABLE ONLY prca_db.api_rodeos ALTER COLUMN event_types SET (pg_attver=67820022560);
ALTER TABLE ONLY prca_db.api_rodeos ALTER COLUMN performances_count SET (pg_attver=67820022560);
ALTER TABLE ONLY prca_db.api_rodeos ALTER COLUMN pull_results SET (pg_attver=67820022560);
ALTER TABLE ONLY prca_db.api_rodeos ALTER COLUMN pull_daysheet SET (pg_attver=67820022560);
ALTER TABLE ONLY prca_db.api_rodeos ALTER COLUMN pull_rodeo SET (pg_attver=67820022560);
ALTER TABLE ONLY prca_db.api_rodeos ALTER COLUMN confidence SET (pg_attver=67820022560);
ALTER TABLE ONLY prca_db.api_rodeos ALTER COLUMN source_url SET (pg_attver=67820022560);
ALTER TABLE ONLY prca_db.api_rodeos ALTER COLUMN source_platform SET (pg_attver=67820022560);
ALTER TABLE ONLY prca_db.api_rodeos ALTER COLUMN scraped_at SET (pg_attver=67820022560);


--
-- Name: api_standings; Type: TABLE; Schema: prca_db; Owner: -
--

CREATE TABLE prca_db.api_standings (
    season integer,
    event text,
    rank integer,
    contestant_name text,
    contestant_id text,
    hometown text,
    earnings numeric,
    rodeos_count text,
    points numeric,
    standing_id text,
    nickname text,
    confidence text,
    row_type text,
    source_url text,
    source_platform text,
    scraped_at text,
    source_id text NOT NULL
);
ALTER TABLE ONLY prca_db.api_standings ALTER COLUMN season SET (pg_attver=67820082672);
ALTER TABLE ONLY prca_db.api_standings ALTER COLUMN event SET (pg_attver=67820082672);
ALTER TABLE ONLY prca_db.api_standings ALTER COLUMN rank SET (pg_attver=67820082672);
ALTER TABLE ONLY prca_db.api_standings ALTER COLUMN contestant_name SET (pg_attver=67820082672);
ALTER TABLE ONLY prca_db.api_standings ALTER COLUMN contestant_id SET (pg_attver=67820082672);
ALTER TABLE ONLY prca_db.api_standings ALTER COLUMN hometown SET (pg_attver=67820082672);
ALTER TABLE ONLY prca_db.api_standings ALTER COLUMN earnings SET (pg_attver=67820082672);
ALTER TABLE ONLY prca_db.api_standings ALTER COLUMN rodeos_count SET (pg_attver=67820082672);
ALTER TABLE ONLY prca_db.api_standings ALTER COLUMN points SET (pg_attver=67820082672);
ALTER TABLE ONLY prca_db.api_standings ALTER COLUMN standing_id SET (pg_attver=67820082672);
ALTER TABLE ONLY prca_db.api_standings ALTER COLUMN nickname SET (pg_attver=67820082672);
ALTER TABLE ONLY prca_db.api_standings ALTER COLUMN confidence SET (pg_attver=67820082672);
ALTER TABLE ONLY prca_db.api_standings ALTER COLUMN row_type SET (pg_attver=67820082672);
ALTER TABLE ONLY prca_db.api_standings ALTER COLUMN source_url SET (pg_attver=67820082672);
ALTER TABLE ONLY prca_db.api_standings ALTER COLUMN source_platform SET (pg_attver=67820082672);
ALTER TABLE ONLY prca_db.api_standings ALTER COLUMN scraped_at SET (pg_attver=67820082672);
ALTER TABLE ONLY prca_db.api_standings ALTER COLUMN source_id SET (pg_attver=67820082672);


--
-- Name: entries; Type: TABLE; Schema: prca_db; Owner: -
--

CREATE TABLE prca_db.entries (
    season integer,
    rodeo_id text,
    session_datetime text,
    session_label text,
    event_code text,
    event_name text,
    contestant_id text,
    contestant_name text,
    hometown text,
    go_position text,
    go_round text,
    team_id text,
    has_turnout text,
    stock_name text,
    source_file text
);
ALTER TABLE ONLY prca_db.entries ALTER COLUMN season SET (pg_attver=67584638176);
ALTER TABLE ONLY prca_db.entries ALTER COLUMN rodeo_id SET (pg_attver=67584638176);
ALTER TABLE ONLY prca_db.entries ALTER COLUMN session_datetime SET (pg_attver=67584638176);
ALTER TABLE ONLY prca_db.entries ALTER COLUMN session_label SET (pg_attver=67584638176);
ALTER TABLE ONLY prca_db.entries ALTER COLUMN event_code SET (pg_attver=67584638176);
ALTER TABLE ONLY prca_db.entries ALTER COLUMN event_name SET (pg_attver=67584638176);
ALTER TABLE ONLY prca_db.entries ALTER COLUMN contestant_id SET (pg_attver=67584638176);
ALTER TABLE ONLY prca_db.entries ALTER COLUMN contestant_name SET (pg_attver=67584638176);
ALTER TABLE ONLY prca_db.entries ALTER COLUMN hometown SET (pg_attver=67584638176);
ALTER TABLE ONLY prca_db.entries ALTER COLUMN go_position SET (pg_attver=67584638176);
ALTER TABLE ONLY prca_db.entries ALTER COLUMN go_round SET (pg_attver=67584638176);
ALTER TABLE ONLY prca_db.entries ALTER COLUMN team_id SET (pg_attver=67584638176);
ALTER TABLE ONLY prca_db.entries ALTER COLUMN has_turnout SET (pg_attver=67584638176);
ALTER TABLE ONLY prca_db.entries ALTER COLUMN stock_name SET (pg_attver=67584638176);
ALTER TABLE ONLY prca_db.entries ALTER COLUMN source_file SET (pg_attver=67584638176);


--
-- Name: event_codes; Type: TABLE; Schema: prca_db; Owner: -
--

CREATE TABLE prca_db.event_codes (
    code text NOT NULL,
    event text,
    timed boolean
);
ALTER TABLE ONLY prca_db.event_codes ALTER COLUMN code SET (pg_attver=67444437232);
ALTER TABLE ONLY prca_db.event_codes ALTER COLUMN event SET (pg_attver=67444437232);
ALTER TABLE ONLY prca_db.event_codes ALTER COLUMN timed SET (pg_attver=67444437232);


--
-- Name: payoffs; Type: TABLE; Schema: prca_db; Owner: -
--

CREATE TABLE prca_db.payoffs (
    season integer,
    rodeo_id text,
    event_code text,
    place text,
    tie text,
    names text,
    n_names text,
    mark text,
    money numeric,
    money_total numeric,
    text text,
    source_file text
);
ALTER TABLE ONLY prca_db.payoffs ALTER COLUMN season SET (pg_attver=67740945384);
ALTER TABLE ONLY prca_db.payoffs ALTER COLUMN rodeo_id SET (pg_attver=67740945384);
ALTER TABLE ONLY prca_db.payoffs ALTER COLUMN event_code SET (pg_attver=67740945384);
ALTER TABLE ONLY prca_db.payoffs ALTER COLUMN place SET (pg_attver=67740945384);
ALTER TABLE ONLY prca_db.payoffs ALTER COLUMN tie SET (pg_attver=67740945384);
ALTER TABLE ONLY prca_db.payoffs ALTER COLUMN names SET (pg_attver=67740945384);
ALTER TABLE ONLY prca_db.payoffs ALTER COLUMN n_names SET (pg_attver=67740945384);
ALTER TABLE ONLY prca_db.payoffs ALTER COLUMN mark SET (pg_attver=67740945384);
ALTER TABLE ONLY prca_db.payoffs ALTER COLUMN money SET (pg_attver=67740945384);
ALTER TABLE ONLY prca_db.payoffs ALTER COLUMN money_total SET (pg_attver=67740945384);
ALTER TABLE ONLY prca_db.payoffs ALTER COLUMN text SET (pg_attver=67740945384);
ALTER TABLE ONLY prca_db.payoffs ALTER COLUMN source_file SET (pg_attver=67740945384);


--
-- Name: rodeos; Type: TABLE; Schema: prca_db; Owner: -
--

CREATE TABLE prca_db.rodeos (
    rodeo_id text NOT NULL,
    season integer,
    name text,
    city text,
    state text,
    start_date date,
    end_date date,
    circuit text,
    source text,
    source_id text
);
ALTER TABLE ONLY prca_db.rodeos ALTER COLUMN rodeo_id SET (pg_attver=67758414112);
ALTER TABLE ONLY prca_db.rodeos ALTER COLUMN season SET (pg_attver=67758414112);
ALTER TABLE ONLY prca_db.rodeos ALTER COLUMN name SET (pg_attver=67758414112);
ALTER TABLE ONLY prca_db.rodeos ALTER COLUMN city SET (pg_attver=67758414112);
ALTER TABLE ONLY prca_db.rodeos ALTER COLUMN state SET (pg_attver=67758414112);
ALTER TABLE ONLY prca_db.rodeos ALTER COLUMN start_date SET (pg_attver=67758414112);
ALTER TABLE ONLY prca_db.rodeos ALTER COLUMN end_date SET (pg_attver=67758414112);
ALTER TABLE ONLY prca_db.rodeos ALTER COLUMN circuit SET (pg_attver=67758414112);
ALTER TABLE ONLY prca_db.rodeos ALTER COLUMN source SET (pg_attver=67758414112);
ALTER TABLE ONLY prca_db.rodeos ALTER COLUMN source_id SET (pg_attver=67758414112);


--
-- Name: runs_archive_dupes; Type: TABLE; Schema: prca_db; Owner: -
--

CREATE TABLE prca_db.runs_archive_dupes (
    season integer,
    event_code text,
    rodeo_id text,
    go_round text,
    round_type text,
    contestant_id text,
    contestant_name text,
    hometown text,
    role text,
    partner_native_id text,
    team_id text,
    mark numeric,
    mark_type text,
    run_tag text,
    place text,
    payoff_grid numeric,
    paid text,
    stock_name text,
    stock_contractor text,
    ride_timestamp text,
    draw_order text,
    source_file text,
    source text,
    archived_at timestamp with time zone,
    archived_reason text
);
ALTER TABLE ONLY prca_db.runs_archive_dupes ALTER COLUMN season SET (pg_attver=86486334432);
ALTER TABLE ONLY prca_db.runs_archive_dupes ALTER COLUMN event_code SET (pg_attver=86486334432);
ALTER TABLE ONLY prca_db.runs_archive_dupes ALTER COLUMN rodeo_id SET (pg_attver=86486334432);
ALTER TABLE ONLY prca_db.runs_archive_dupes ALTER COLUMN go_round SET (pg_attver=86486334432);
ALTER TABLE ONLY prca_db.runs_archive_dupes ALTER COLUMN round_type SET (pg_attver=86486334432);
ALTER TABLE ONLY prca_db.runs_archive_dupes ALTER COLUMN contestant_id SET (pg_attver=86486334432);
ALTER TABLE ONLY prca_db.runs_archive_dupes ALTER COLUMN contestant_name SET (pg_attver=86486334432);
ALTER TABLE ONLY prca_db.runs_archive_dupes ALTER COLUMN hometown SET (pg_attver=86486334432);
ALTER TABLE ONLY prca_db.runs_archive_dupes ALTER COLUMN role SET (pg_attver=86486334432);
ALTER TABLE ONLY prca_db.runs_archive_dupes ALTER COLUMN partner_native_id SET (pg_attver=86486334432);
ALTER TABLE ONLY prca_db.runs_archive_dupes ALTER COLUMN team_id SET (pg_attver=86486334432);
ALTER TABLE ONLY prca_db.runs_archive_dupes ALTER COLUMN mark SET (pg_attver=86486334432);
ALTER TABLE ONLY prca_db.runs_archive_dupes ALTER COLUMN mark_type SET (pg_attver=86486334432);
ALTER TABLE ONLY prca_db.runs_archive_dupes ALTER COLUMN run_tag SET (pg_attver=86486334432);
ALTER TABLE ONLY prca_db.runs_archive_dupes ALTER COLUMN place SET (pg_attver=86486334432);
ALTER TABLE ONLY prca_db.runs_archive_dupes ALTER COLUMN payoff_grid SET (pg_attver=86486334432);
ALTER TABLE ONLY prca_db.runs_archive_dupes ALTER COLUMN paid SET (pg_attver=86486334432);
ALTER TABLE ONLY prca_db.runs_archive_dupes ALTER COLUMN stock_name SET (pg_attver=86486334432);
ALTER TABLE ONLY prca_db.runs_archive_dupes ALTER COLUMN stock_contractor SET (pg_attver=86486334432);
ALTER TABLE ONLY prca_db.runs_archive_dupes ALTER COLUMN ride_timestamp SET (pg_attver=86486334432);
ALTER TABLE ONLY prca_db.runs_archive_dupes ALTER COLUMN draw_order SET (pg_attver=86486334432);
ALTER TABLE ONLY prca_db.runs_archive_dupes ALTER COLUMN source_file SET (pg_attver=86486334432);
ALTER TABLE ONLY prca_db.runs_archive_dupes ALTER COLUMN source SET (pg_attver=86486334432);
ALTER TABLE ONLY prca_db.runs_archive_dupes ALTER COLUMN archived_at SET (pg_attver=86486334432);
ALTER TABLE ONLY prca_db.runs_archive_dupes ALTER COLUMN archived_reason SET (pg_attver=86486334432);


--
-- Name: runs_season_fix_log; Type: TABLE; Schema: prca_db; Owner: -
--

CREATE TABLE prca_db.runs_season_fix_log (
    rodeo_id text,
    what text,
    season_from integer,
    season_to integer,
    rows_moved integer,
    fixed_at timestamp with time zone DEFAULT now()
);
ALTER TABLE ONLY prca_db.runs_season_fix_log ALTER COLUMN rodeo_id SET (pg_attver=86492492440);
ALTER TABLE ONLY prca_db.runs_season_fix_log ALTER COLUMN what SET (pg_attver=86492492440);
ALTER TABLE ONLY prca_db.runs_season_fix_log ALTER COLUMN season_from SET (pg_attver=86492492440);
ALTER TABLE ONLY prca_db.runs_season_fix_log ALTER COLUMN season_to SET (pg_attver=86492492440);
ALTER TABLE ONLY prca_db.runs_season_fix_log ALTER COLUMN rows_moved SET (pg_attver=86492492440);
ALTER TABLE ONLY prca_db.runs_season_fix_log ALTER COLUMN fixed_at SET (pg_attver=86492492440);


--
-- Name: world_standings; Type: TABLE; Schema: prca_db; Owner: -
--

CREATE TABLE prca_db.world_standings (
    source_id text NOT NULL,
    season integer,
    event_code text,
    rank integer,
    contestant_id text,
    contestant_name text,
    hometown text,
    earnings numeric,
    source text
);
ALTER TABLE ONLY prca_db.world_standings ALTER COLUMN source_id SET (pg_attver=67758462200);
ALTER TABLE ONLY prca_db.world_standings ALTER COLUMN season SET (pg_attver=67758462200);
ALTER TABLE ONLY prca_db.world_standings ALTER COLUMN event_code SET (pg_attver=67758462200);
ALTER TABLE ONLY prca_db.world_standings ALTER COLUMN rank SET (pg_attver=67758462200);
ALTER TABLE ONLY prca_db.world_standings ALTER COLUMN contestant_id SET (pg_attver=67758462200);
ALTER TABLE ONLY prca_db.world_standings ALTER COLUMN contestant_name SET (pg_attver=67758462200);
ALTER TABLE ONLY prca_db.world_standings ALTER COLUMN hometown SET (pg_attver=67758462200);
ALTER TABLE ONLY prca_db.world_standings ALTER COLUMN earnings SET (pg_attver=67758462200);
ALTER TABLE ONLY prca_db.world_standings ALTER COLUMN source SET (pg_attver=67758462200);


--
-- Name: gbf_elite_stallions; Type: TABLE; Schema: roping_db; Owner: -
--

CREATE TABLE roping_db.gbf_elite_stallions (
    source_id text NOT NULL,
    stallion text,
    year integer,
    notes text,
    source_url text,
    fetched_at timestamp with time zone
);
ALTER TABLE ONLY roping_db.gbf_elite_stallions ALTER COLUMN source_id SET (pg_attver=69608165760);
ALTER TABLE ONLY roping_db.gbf_elite_stallions ALTER COLUMN stallion SET (pg_attver=69608165760);
ALTER TABLE ONLY roping_db.gbf_elite_stallions ALTER COLUMN year SET (pg_attver=69608165760);
ALTER TABLE ONLY roping_db.gbf_elite_stallions ALTER COLUMN notes SET (pg_attver=69608165760);
ALTER TABLE ONLY roping_db.gbf_elite_stallions ALTER COLUMN source_url SET (pg_attver=69608165760);
ALTER TABLE ONLY roping_db.gbf_elite_stallions ALTER COLUMN fetched_at SET (pg_attver=69608165760);


--
-- Name: horses; Type: TABLE; Schema: roping_db; Owner: -
--

CREATE TABLE roping_db.horses (
    horse_norm text NOT NULL,
    horse_name text,
    sire text,
    dam text,
    sources text[],
    appearances bigint,
    example_url text,
    allbreed_horse_id text,
    reg_no text,
    breed text,
    dob text,
    allbreed_url text,
    allbreed_sire text,
    allbreed_dam text,
    match_confidence text,
    ab_candidates bigint,
    needs_user_input boolean GENERATED ALWAYS AS (((allbreed_horse_id IS NULL) OR (match_confidence IS DISTINCT FROM 'name+sire'::text))) STORED
);
ALTER TABLE ONLY roping_db.horses ALTER COLUMN horse_norm SET (pg_attver=76336352568);
ALTER TABLE ONLY roping_db.horses ALTER COLUMN horse_name SET (pg_attver=76336352568);
ALTER TABLE ONLY roping_db.horses ALTER COLUMN sire SET (pg_attver=76336352568);
ALTER TABLE ONLY roping_db.horses ALTER COLUMN dam SET (pg_attver=76336352568);
ALTER TABLE ONLY roping_db.horses ALTER COLUMN sources SET (pg_attver=76336352568);
ALTER TABLE ONLY roping_db.horses ALTER COLUMN appearances SET (pg_attver=76336352568);
ALTER TABLE ONLY roping_db.horses ALTER COLUMN example_url SET (pg_attver=76336352568);
ALTER TABLE ONLY roping_db.horses ALTER COLUMN allbreed_horse_id SET (pg_attver=76336352568);
ALTER TABLE ONLY roping_db.horses ALTER COLUMN reg_no SET (pg_attver=76336352568);
ALTER TABLE ONLY roping_db.horses ALTER COLUMN breed SET (pg_attver=76336352568);
ALTER TABLE ONLY roping_db.horses ALTER COLUMN dob SET (pg_attver=76336352568);
ALTER TABLE ONLY roping_db.horses ALTER COLUMN allbreed_url SET (pg_attver=76336352568);
ALTER TABLE ONLY roping_db.horses ALTER COLUMN allbreed_sire SET (pg_attver=76336352568);
ALTER TABLE ONLY roping_db.horses ALTER COLUMN allbreed_dam SET (pg_attver=76336352568);
ALTER TABLE ONLY roping_db.horses ALTER COLUMN match_confidence SET (pg_attver=76336352568);
ALTER TABLE ONLY roping_db.horses ALTER COLUMN ab_candidates SET (pg_attver=76336352568);
ALTER TABLE ONLY roping_db.horses ALTER COLUMN needs_user_input SET (pg_attver=76369887424);


--
-- Name: COLUMN horses.needs_user_input; Type: COMMENT; Schema: roping_db; Owner: -
--

COMMENT ON COLUMN roping_db.horses.needs_user_input IS 'Kinnon 2026-12-16 05:39Z: unmatched/unconfirmed horse details stay blank; users fill them in over time.';


--
-- Name: jackpot_events; Type: TABLE; Schema: roping_db; Owner: -
--

CREATE TABLE roping_db.jackpot_events (
    source_id text NOT NULL,
    association text,
    event_id text,
    event_name text,
    producer text,
    start_date date,
    end_date date,
    city text,
    state text,
    total_payout numeric,
    source_url text,
    fetched_at timestamp with time zone
);
ALTER TABLE ONLY roping_db.jackpot_events ALTER COLUMN source_id SET (pg_attver=68906508960);
ALTER TABLE ONLY roping_db.jackpot_events ALTER COLUMN association SET (pg_attver=68906508960);
ALTER TABLE ONLY roping_db.jackpot_events ALTER COLUMN event_id SET (pg_attver=68906508960);
ALTER TABLE ONLY roping_db.jackpot_events ALTER COLUMN event_name SET (pg_attver=68906508960);
ALTER TABLE ONLY roping_db.jackpot_events ALTER COLUMN producer SET (pg_attver=68906508960);
ALTER TABLE ONLY roping_db.jackpot_events ALTER COLUMN start_date SET (pg_attver=68906508960);
ALTER TABLE ONLY roping_db.jackpot_events ALTER COLUMN end_date SET (pg_attver=68906508960);
ALTER TABLE ONLY roping_db.jackpot_events ALTER COLUMN city SET (pg_attver=68906508960);
ALTER TABLE ONLY roping_db.jackpot_events ALTER COLUMN state SET (pg_attver=68906508960);
ALTER TABLE ONLY roping_db.jackpot_events ALTER COLUMN total_payout SET (pg_attver=68906508960);
ALTER TABLE ONLY roping_db.jackpot_events ALTER COLUMN source_url SET (pg_attver=68906508960);
ALTER TABLE ONLY roping_db.jackpot_events ALTER COLUMN fetched_at SET (pg_attver=68906508960);


--
-- Name: nfr_horses; Type: TABLE; Schema: roping_db; Owner: -
--

CREATE TABLE roping_db.nfr_horses (
    source_id text NOT NULL,
    year integer,
    side text,
    roper text,
    horse text,
    barn_name text,
    sex text,
    foal_year integer,
    sire text,
    dam text,
    dam_sire text,
    owner text,
    breeder text,
    source_url text,
    fetched_at timestamp with time zone
);
ALTER TABLE ONLY roping_db.nfr_horses ALTER COLUMN source_id SET (pg_attver=69608687632);
ALTER TABLE ONLY roping_db.nfr_horses ALTER COLUMN year SET (pg_attver=69608687632);
ALTER TABLE ONLY roping_db.nfr_horses ALTER COLUMN side SET (pg_attver=69608687632);
ALTER TABLE ONLY roping_db.nfr_horses ALTER COLUMN roper SET (pg_attver=69608687632);
ALTER TABLE ONLY roping_db.nfr_horses ALTER COLUMN horse SET (pg_attver=69608687632);
ALTER TABLE ONLY roping_db.nfr_horses ALTER COLUMN barn_name SET (pg_attver=69608687632);
ALTER TABLE ONLY roping_db.nfr_horses ALTER COLUMN sex SET (pg_attver=69608687632);
ALTER TABLE ONLY roping_db.nfr_horses ALTER COLUMN foal_year SET (pg_attver=69608687632);
ALTER TABLE ONLY roping_db.nfr_horses ALTER COLUMN sire SET (pg_attver=69608687632);
ALTER TABLE ONLY roping_db.nfr_horses ALTER COLUMN dam SET (pg_attver=69608687632);
ALTER TABLE ONLY roping_db.nfr_horses ALTER COLUMN dam_sire SET (pg_attver=69608687632);
ALTER TABLE ONLY roping_db.nfr_horses ALTER COLUMN owner SET (pg_attver=69608687632);
ALTER TABLE ONLY roping_db.nfr_horses ALTER COLUMN breeder SET (pg_attver=69608687632);
ALTER TABLE ONLY roping_db.nfr_horses ALTER COLUMN source_url SET (pg_attver=69608687632);
ALTER TABLE ONLY roping_db.nfr_horses ALTER COLUMN fetched_at SET (pg_attver=69608687632);


--
-- Name: prca_entries; Type: VIEW; Schema: roping_db; Owner: -
--

CREATE VIEW roping_db.prca_entries WITH (security_invoker='true') AS
 SELECT season,
    rodeo_id,
    session_datetime,
    session_label,
    event_code,
    event_name,
    contestant_id,
    contestant_name,
    hometown,
    go_position,
    go_round,
    team_id,
    has_turnout,
    stock_name,
    source_file
   FROM prca_db.entries
  WHERE (event_code = ANY (ARRAY['TR'::text, 'TD'::text, 'LB'::text, 'SR'::text]));


--
-- Name: prca_history; Type: VIEW; Schema: roping_db; Owner: -
--

CREATE VIEW roping_db.prca_history WITH (security_invoker='true') AS
 SELECT source_id,
    season,
    rodeo_id,
    event_code,
    go_round,
    place,
    contestant_id,
    contestant_name,
    hometown,
    team_id,
    partner_id,
    mark,
    money,
    stock_name,
    source
   FROM prca_db.history_results
  WHERE (event_code = ANY (ARRAY['TR'::text, 'TD'::text, 'LB'::text, 'SR'::text]));


--
-- Name: prca_payoffs; Type: VIEW; Schema: roping_db; Owner: -
--

CREATE VIEW roping_db.prca_payoffs WITH (security_invoker='true') AS
 SELECT season,
    rodeo_id,
    event_code,
    place,
    tie,
    names,
    n_names,
    mark,
    money,
    money_total,
    text,
    source_file
   FROM prca_db.payoffs
  WHERE (event_code = ANY (ARRAY['TR'::text, 'TD'::text, 'LB'::text, 'SR'::text, 'AA'::text]));


--
-- Name: prca_runs; Type: VIEW; Schema: roping_db; Owner: -
--

CREATE VIEW roping_db.prca_runs WITH (security_invoker='true') AS
 SELECT season,
    event_code,
    rodeo_id,
    go_round,
    round_type,
    contestant_id,
    contestant_name,
    hometown,
    role,
    partner_native_id,
    team_id,
    mark,
    mark_type,
    run_tag,
    place,
    payoff_grid,
    paid,
    stock_name,
    stock_contractor,
    ride_timestamp,
    draw_order,
    source_file,
    source
   FROM prca_db.runs
  WHERE (event_code = ANY (ARRAY['TR'::text, 'TD'::text, 'LB'::text, 'SR'::text]));


--
-- Name: riata_stallions; Type: TABLE; Schema: roping_db; Owner: -
--

CREATE TABLE roping_db.riata_stallions (
    source_id text NOT NULL,
    stallion text,
    list text,
    year integer,
    sire text,
    dam text,
    owner text,
    source_url text,
    fetched_at timestamp with time zone
);
ALTER TABLE ONLY roping_db.riata_stallions ALTER COLUMN source_id SET (pg_attver=69607200928);
ALTER TABLE ONLY roping_db.riata_stallions ALTER COLUMN stallion SET (pg_attver=69607200928);
ALTER TABLE ONLY roping_db.riata_stallions ALTER COLUMN list SET (pg_attver=69607200928);
ALTER TABLE ONLY roping_db.riata_stallions ALTER COLUMN year SET (pg_attver=69607200928);
ALTER TABLE ONLY roping_db.riata_stallions ALTER COLUMN sire SET (pg_attver=69607200928);
ALTER TABLE ONLY roping_db.riata_stallions ALTER COLUMN dam SET (pg_attver=69607200928);
ALTER TABLE ONLY roping_db.riata_stallions ALTER COLUMN owner SET (pg_attver=69607200928);
ALTER TABLE ONLY roping_db.riata_stallions ALTER COLUMN source_url SET (pg_attver=69607200928);
ALTER TABLE ONLY roping_db.riata_stallions ALTER COLUMN fetched_at SET (pg_attver=69607200928);


--
-- Name: ropers; Type: TABLE; Schema: roping_db; Owner: -
--

CREATE TABLE roping_db.ropers (
    contestant_id text,
    roper_name text,
    hometown text,
    events text[],
    runs bigint,
    usd_grid numeric,
    first_season integer,
    last_season integer
);
ALTER TABLE ONLY roping_db.ropers ALTER COLUMN contestant_id SET (pg_attver=67815485856);
ALTER TABLE ONLY roping_db.ropers ALTER COLUMN roper_name SET (pg_attver=67815485856);
ALTER TABLE ONLY roping_db.ropers ALTER COLUMN hometown SET (pg_attver=67815485856);
ALTER TABLE ONLY roping_db.ropers ALTER COLUMN events SET (pg_attver=67815485856);
ALTER TABLE ONLY roping_db.ropers ALTER COLUMN runs SET (pg_attver=67815485856);
ALTER TABLE ONLY roping_db.ropers ALTER COLUMN usd_grid SET (pg_attver=67815485856);
ALTER TABLE ONLY roping_db.ropers ALTER COLUMN first_season SET (pg_attver=67815485856);
ALTER TABLE ONLY roping_db.ropers ALTER COLUMN last_season SET (pg_attver=67815485856);


--
-- Name: teams; Type: TABLE; Schema: roping_db; Owner: -
--

CREATE TABLE roping_db.teams (
    header_id text,
    header text,
    heeler_id text,
    runs bigint,
    clean_runs bigint,
    best_time numeric,
    header_usd_grid numeric,
    first_season integer,
    last_season integer
);
ALTER TABLE ONLY roping_db.teams ALTER COLUMN header_id SET (pg_attver=67816641968);
ALTER TABLE ONLY roping_db.teams ALTER COLUMN header SET (pg_attver=67816641968);
ALTER TABLE ONLY roping_db.teams ALTER COLUMN heeler_id SET (pg_attver=67816641968);
ALTER TABLE ONLY roping_db.teams ALTER COLUMN runs SET (pg_attver=67816641968);
ALTER TABLE ONLY roping_db.teams ALTER COLUMN clean_runs SET (pg_attver=67816641968);
ALTER TABLE ONLY roping_db.teams ALTER COLUMN best_time SET (pg_attver=67816641968);
ALTER TABLE ONLY roping_db.teams ALTER COLUMN header_usd_grid SET (pg_attver=67816641968);
ALTER TABLE ONLY roping_db.teams ALTER COLUMN first_season SET (pg_attver=67816641968);
ALTER TABLE ONLY roping_db.teams ALTER COLUMN last_season SET (pg_attver=67816641968);


--
-- Name: track_stats id; Type: DEFAULT; Schema: equine_db; Owner: -
--

ALTER TABLE ONLY equine_db.track_stats ALTER COLUMN id SET DEFAULT nextval('equine_db.track_stats_id_seq'::regclass);


--
-- Name: ent_archive id; Type: DEFAULT; Schema: horsegpt_read; Owner: -
--

ALTER TABLE ONLY horsegpt_read.ent_archive ALTER COLUMN id SET DEFAULT nextval('horsegpt_read.ent_archive_id_seq'::regclass);


--
-- Name: wpra_world_standings wpra_world_standings_pkey; Type: CONSTRAINT; Schema: barrel_db; Owner: -
--

ALTER TABLE ONLY barrel_db.wpra_world_standings
    ADD CONSTRAINT wpra_world_standings_pkey PRIMARY KEY (season, rank, name);


--
-- Name: associations associations_pkey; Type: CONSTRAINT; Schema: equine_db; Owner: -
--

ALTER TABLE ONLY equine_db.associations
    ADD CONSTRAINT associations_pkey PRIMARY KEY (id);


--
-- Name: associations associations_slug_key; Type: CONSTRAINT; Schema: equine_db; Owner: -
--

ALTER TABLE ONLY equine_db.associations
    ADD CONSTRAINT associations_slug_key UNIQUE (slug);


--
-- Name: audit_log audit_log_pkey; Type: CONSTRAINT; Schema: equine_db; Owner: -
--

ALTER TABLE ONLY equine_db.audit_log
    ADD CONSTRAINT audit_log_pkey PRIMARY KEY (id);


--
-- Name: class_types class_types_discipline_id_association_id_name_key; Type: CONSTRAINT; Schema: equine_db; Owner: -
--

ALTER TABLE ONLY equine_db.class_types
    ADD CONSTRAINT class_types_discipline_id_association_id_name_key UNIQUE (discipline_id, association_id, name);


--
-- Name: class_types class_types_pkey; Type: CONSTRAINT; Schema: equine_db; Owner: -
--

ALTER TABLE ONLY equine_db.class_types
    ADD CONSTRAINT class_types_pkey PRIMARY KEY (id);


--
-- Name: contribution_votes contribution_votes_contribution_id_voter_key; Type: CONSTRAINT; Schema: equine_db; Owner: -
--

ALTER TABLE ONLY equine_db.contribution_votes
    ADD CONSTRAINT contribution_votes_contribution_id_voter_key UNIQUE (contribution_id, voter);


--
-- Name: contribution_votes contribution_votes_pkey; Type: CONSTRAINT; Schema: equine_db; Owner: -
--

ALTER TABLE ONLY equine_db.contribution_votes
    ADD CONSTRAINT contribution_votes_pkey PRIMARY KEY (id);


--
-- Name: contributions contributions_pkey; Type: CONSTRAINT; Schema: equine_db; Owner: -
--

ALTER TABLE ONLY equine_db.contributions
    ADD CONSTRAINT contributions_pkey PRIMARY KEY (id);


--
-- Name: contributor_reputation contributor_reputation_pkey; Type: CONSTRAINT; Schema: equine_db; Owner: -
--

ALTER TABLE ONLY equine_db.contributor_reputation
    ADD CONSTRAINT contributor_reputation_pkey PRIMARY KEY (user_id);


--
-- Name: disciplines disciplines_pkey; Type: CONSTRAINT; Schema: equine_db; Owner: -
--

ALTER TABLE ONLY equine_db.disciplines
    ADD CONSTRAINT disciplines_pkey PRIMARY KEY (id);


--
-- Name: event_classes event_classes_pkey; Type: CONSTRAINT; Schema: equine_db; Owner: -
--

ALTER TABLE ONLY equine_db.event_classes
    ADD CONSTRAINT event_classes_pkey PRIMARY KEY (id);


--
-- Name: events events_pkey; Type: CONSTRAINT; Schema: equine_db; Owner: -
--

ALTER TABLE ONLY equine_db.events
    ADD CONSTRAINT events_pkey PRIMARY KEY (id);


--
-- Name: events events_source_key_key; Type: CONSTRAINT; Schema: equine_db; Owner: -
--

ALTER TABLE ONLY equine_db.events
    ADD CONSTRAINT events_source_key_key UNIQUE (source_key);


--
-- Name: evidence evidence_pkey; Type: CONSTRAINT; Schema: equine_db; Owner: -
--

ALTER TABLE ONLY equine_db.evidence
    ADD CONSTRAINT evidence_pkey PRIMARY KEY (id);


--
-- Name: field_defs field_defs_entity_discipline_id_key_key; Type: CONSTRAINT; Schema: equine_db; Owner: -
--

ALTER TABLE ONLY equine_db.field_defs
    ADD CONSTRAINT field_defs_entity_discipline_id_key_key UNIQUE (entity, discipline_id, key);


--
-- Name: field_defs field_defs_pkey; Type: CONSTRAINT; Schema: equine_db; Owner: -
--

ALTER TABLE ONLY equine_db.field_defs
    ADD CONSTRAINT field_defs_pkey PRIMARY KEY (id);


--
-- Name: horse_names horse_names_pkey; Type: CONSTRAINT; Schema: equine_db; Owner: -
--

ALTER TABLE ONLY equine_db.horse_names
    ADD CONSTRAINT horse_names_pkey PRIMARY KEY (horse_id, name);


--
-- Name: horses horses_pkey; Type: CONSTRAINT; Schema: equine_db; Owner: -
--

ALTER TABLE ONLY equine_db.horses
    ADD CONSTRAINT horses_pkey PRIMARY KEY (id);


--
-- Name: people people_pkey; Type: CONSTRAINT; Schema: equine_db; Owner: -
--

ALTER TABLE ONLY equine_db.people
    ADD CONSTRAINT people_pkey PRIMARY KEY (id);


--
-- Name: program_horses program_horses_pkey; Type: CONSTRAINT; Schema: equine_db; Owner: -
--

ALTER TABLE ONLY equine_db.program_horses
    ADD CONSTRAINT program_horses_pkey PRIMARY KEY (id);


--
-- Name: programs programs_pkey; Type: CONSTRAINT; Schema: equine_db; Owner: -
--

ALTER TABLE ONLY equine_db.programs
    ADD CONSTRAINT programs_pkey PRIMARY KEY (id);


--
-- Name: programs programs_slug_key; Type: CONSTRAINT; Schema: equine_db; Owner: -
--

ALTER TABLE ONLY equine_db.programs
    ADD CONSTRAINT programs_slug_key UNIQUE (slug);


--
-- Name: results results_pkey; Type: CONSTRAINT; Schema: equine_db; Owner: -
--

ALTER TABLE ONLY equine_db.results
    ADD CONSTRAINT results_pkey PRIMARY KEY (id);


--
-- Name: results results_source_row_key_key; Type: CONSTRAINT; Schema: equine_db; Owner: -
--

ALTER TABLE ONLY equine_db.results
    ADD CONSTRAINT results_source_row_key_key UNIQUE (source_row_key);


--
-- Name: sales sales_pkey; Type: CONSTRAINT; Schema: equine_db; Owner: -
--

ALTER TABLE ONLY equine_db.sales
    ADD CONSTRAINT sales_pkey PRIMARY KEY (id);


--
-- Name: sales sales_source_row_key_key; Type: CONSTRAINT; Schema: equine_db; Owner: -
--

ALTER TABLE ONLY equine_db.sales
    ADD CONSTRAINT sales_source_row_key_key UNIQUE (source_row_key);


--
-- Name: sources sources_pkey; Type: CONSTRAINT; Schema: equine_db; Owner: -
--

ALTER TABLE ONLY equine_db.sources
    ADD CONSTRAINT sources_pkey PRIMARY KEY (id);


--
-- Name: sources sources_slug_key; Type: CONSTRAINT; Schema: equine_db; Owner: -
--

ALTER TABLE ONLY equine_db.sources
    ADD CONSTRAINT sources_slug_key UNIQUE (slug);


--
-- Name: track_stats track_stats_pkey; Type: CONSTRAINT; Schema: equine_db; Owner: -
--

ALTER TABLE ONLY equine_db.track_stats
    ADD CONSTRAINT track_stats_pkey PRIMARY KEY (id);


--
-- Name: access access_pkey; Type: CONSTRAINT; Schema: horsegpt_read; Owner: -
--

ALTER TABLE ONLY horsegpt_read.access
    ADD CONSTRAINT access_pkey PRIMARY KEY (key_hash);


--
-- Name: barrel_events barrel_events_pkey; Type: CONSTRAINT; Schema: horsegpt_read; Owner: -
--

ALTER TABLE ONLY horsegpt_read.barrel_events
    ADD CONSTRAINT barrel_events_pkey PRIMARY KEY (event_ref);


--
-- Name: business_facet_counts business_facet_counts_pkey; Type: CONSTRAINT; Schema: horsegpt_read; Owner: -
--

ALTER TABLE ONLY horsegpt_read.business_facet_counts
    ADD CONSTRAINT business_facet_counts_pkey PRIMARY KEY (ord);


--
-- Name: businesses businesses_pkey; Type: CONSTRAINT; Schema: horsegpt_read; Owner: -
--

ALTER TABLE ONLY horsegpt_read.businesses
    ADD CONSTRAINT businesses_pkey PRIMARY KEY (listing_id);


--
-- Name: businesses businesses_slug_key; Type: CONSTRAINT; Schema: horsegpt_read; Owner: -
--

ALTER TABLE ONLY horsegpt_read.businesses
    ADD CONSTRAINT businesses_slug_key UNIQUE (slug);


--
-- Name: discipline_counts discipline_counts_pkey; Type: CONSTRAINT; Schema: horsegpt_read; Owner: -
--

ALTER TABLE ONLY horsegpt_read.discipline_counts
    ADD CONSTRAINT discipline_counts_pkey PRIMARY KEY (discipline_id);


--
-- Name: ent_archive ent_archive_pkey; Type: CONSTRAINT; Schema: horsegpt_read; Owner: -
--

ALTER TABLE ONLY horsegpt_read.ent_archive
    ADD CONSTRAINT ent_archive_pkey PRIMARY KEY (id);


--
-- Name: ent_horse ent_horse_pkey; Type: CONSTRAINT; Schema: horsegpt_read; Owner: -
--

ALTER TABLE ONLY horsegpt_read.ent_horse
    ADD CONSTRAINT ent_horse_pkey PRIMARY KEY (slug);


--
-- Name: ent_keep ent_keep_pkey; Type: CONSTRAINT; Schema: horsegpt_read; Owner: -
--

ALTER TABLE ONLY horsegpt_read.ent_keep
    ADD CONSTRAINT ent_keep_pkey PRIMARY KEY (kind, slug);


--
-- Name: ent_maybe_same ent_maybe_same_pkey; Type: CONSTRAINT; Schema: horsegpt_read; Owner: -
--

ALTER TABLE ONLY horsegpt_read.ent_maybe_same
    ADD CONSTRAINT ent_maybe_same_pkey PRIMARY KEY (kind, slug_a, slug_b);


--
-- Name: ent_nick ent_nick_pkey; Type: CONSTRAINT; Schema: horsegpt_read; Owner: -
--

ALTER TABLE ONLY horsegpt_read.ent_nick
    ADD CONSTRAINT ent_nick_pkey PRIMARY KEY (nick);


--
-- Name: ent_person ent_person_pkey; Type: CONSTRAINT; Schema: horsegpt_read; Owner: -
--

ALTER TABLE ONLY horsegpt_read.ent_person
    ADD CONSTRAINT ent_person_pkey PRIMARY KEY (slug);


--
-- Name: fix_20261216j fix_20261216j_pkey; Type: CONSTRAINT; Schema: horsegpt_read; Owner: -
--

ALTER TABLE ONLY horsegpt_read.fix_20261216j
    ADD CONSTRAINT fix_20261216j_pkey PRIMARY KEY (listing_id);


--
-- Name: leaderboards leaderboards_pkey; Type: CONSTRAINT; Schema: horsegpt_read; Owner: -
--

ALTER TABLE ONLY horsegpt_read.leaderboards
    ADD CONSTRAINT leaderboards_pkey PRIMARY KEY (board, season, rank);


--
-- Name: listing_admin_log listing_admin_log_pkey; Type: CONSTRAINT; Schema: horsegpt_read; Owner: -
--

ALTER TABLE ONLY horsegpt_read.listing_admin_log
    ADD CONSTRAINT listing_admin_log_pkey PRIMARY KEY (id);


--
-- Name: listing_google listing_google_pkey; Type: CONSTRAINT; Schema: horsegpt_read; Owner: -
--

ALTER TABLE ONLY horsegpt_read.listing_google
    ADD CONSTRAINT listing_google_pkey PRIMARY KEY (listing_id);


--
-- Name: listing_merge listing_merge_pkey; Type: CONSTRAINT; Schema: horsegpt_read; Owner: -
--

ALTER TABLE ONLY horsegpt_read.listing_merge
    ADD CONSTRAINT listing_merge_pkey PRIMARY KEY (dup_id);


--
-- Name: listing_site listing_site_pkey; Type: CONSTRAINT; Schema: horsegpt_read; Owner: -
--

ALTER TABLE ONLY horsegpt_read.listing_site
    ADD CONSTRAINT listing_site_pkey PRIMARY KEY (listing_id);


--
-- Name: listing_social_site listing_social_site_pkey; Type: CONSTRAINT; Schema: horsegpt_read; Owner: -
--

ALTER TABLE ONLY horsegpt_read.listing_social_site
    ADD CONSTRAINT listing_social_site_pkey PRIMARY KEY (listing_id);


--
-- Name: listing_type listing_type_pkey; Type: CONSTRAINT; Schema: horsegpt_read; Owner: -
--

ALTER TABLE ONLY horsegpt_read.listing_type
    ADD CONSTRAINT listing_type_pkey PRIMARY KEY (listing_id);


--
-- Name: prca_season_money prca_season_money_pkey; Type: CONSTRAINT; Schema: horsegpt_read; Owner: -
--

ALTER TABLE ONLY horsegpt_read.prca_season_money
    ADD CONSTRAINT prca_season_money_pkey PRIMARY KEY (season, event_code, contestant_id);


--
-- Name: results_coverage_by_source results_coverage_by_source_pkey; Type: CONSTRAINT; Schema: horsegpt_read; Owner: -
--

ALTER TABLE ONLY horsegpt_read.results_coverage_by_source
    ADD CONSTRAINT results_coverage_by_source_pkey PRIMARY KEY (discipline_id, source_db, source_table);


--
-- Name: season_event_rules season_event_rules_pkey; Type: CONSTRAINT; Schema: horsegpt_read; Owner: -
--

ALTER TABLE ONLY horsegpt_read.season_event_rules
    ADD CONSTRAINT season_event_rules_pkey PRIMARY KEY (assoc, match_kind, label_like);


--
-- Name: season_rules season_rules_pkey; Type: CONSTRAINT; Schema: horsegpt_read; Owner: -
--

ALTER TABLE ONLY horsegpt_read.season_rules
    ADD CONSTRAINT season_rules_pkey PRIMARY KEY (assoc);


--
-- Name: wpra_season_money wpra_season_money_pkey; Type: CONSTRAINT; Schema: horsegpt_read; Owner: -
--

ALTER TABLE ONLY horsegpt_read.wpra_season_money
    ADD CONSTRAINT wpra_season_money_pkey PRIMARY KEY (season, rider_norm);


--
-- Name: api_contestants api_contestants_pkey; Type: CONSTRAINT; Schema: prca_db; Owner: -
--

ALTER TABLE ONLY prca_db.api_contestants
    ADD CONSTRAINT api_contestants_pkey PRIMARY KEY (source_id);


--
-- Name: api_daysheets api_daysheets_pkey; Type: CONSTRAINT; Schema: prca_db; Owner: -
--

ALTER TABLE ONLY prca_db.api_daysheets
    ADD CONSTRAINT api_daysheets_pkey PRIMARY KEY (source_id);


--
-- Name: api_performances api_performances_pkey; Type: CONSTRAINT; Schema: prca_db; Owner: -
--

ALTER TABLE ONLY prca_db.api_performances
    ADD CONSTRAINT api_performances_pkey PRIMARY KEY (source_id);


--
-- Name: api_results api_results_pkey; Type: CONSTRAINT; Schema: prca_db; Owner: -
--

ALTER TABLE ONLY prca_db.api_results
    ADD CONSTRAINT api_results_pkey PRIMARY KEY (source_id);


--
-- Name: api_rodeos api_rodeos_pkey; Type: CONSTRAINT; Schema: prca_db; Owner: -
--

ALTER TABLE ONLY prca_db.api_rodeos
    ADD CONSTRAINT api_rodeos_pkey PRIMARY KEY (source_id);


--
-- Name: api_standings api_standings_pkey; Type: CONSTRAINT; Schema: prca_db; Owner: -
--

ALTER TABLE ONLY prca_db.api_standings
    ADD CONSTRAINT api_standings_pkey PRIMARY KEY (source_id);


--
-- Name: event_codes event_codes_pkey; Type: CONSTRAINT; Schema: prca_db; Owner: -
--

ALTER TABLE ONLY prca_db.event_codes
    ADD CONSTRAINT event_codes_pkey PRIMARY KEY (code);


--
-- Name: history_results history_results_pkey; Type: CONSTRAINT; Schema: prca_db; Owner: -
--

ALTER TABLE ONLY prca_db.history_results
    ADD CONSTRAINT history_results_pkey PRIMARY KEY (source_id);


--
-- Name: rodeos rodeos_pkey; Type: CONSTRAINT; Schema: prca_db; Owner: -
--

ALTER TABLE ONLY prca_db.rodeos
    ADD CONSTRAINT rodeos_pkey PRIMARY KEY (rodeo_id);


--
-- Name: world_standings world_standings_pkey; Type: CONSTRAINT; Schema: prca_db; Owner: -
--

ALTER TABLE ONLY prca_db.world_standings
    ADD CONSTRAINT world_standings_pkey PRIMARY KEY (source_id);


--
-- Name: gbf_elite_stallions gbf_elite_stallions_pkey; Type: CONSTRAINT; Schema: roping_db; Owner: -
--

ALTER TABLE ONLY roping_db.gbf_elite_stallions
    ADD CONSTRAINT gbf_elite_stallions_pkey PRIMARY KEY (source_id);


--
-- Name: gbf_results gbf_results_pkey; Type: CONSTRAINT; Schema: roping_db; Owner: -
--

ALTER TABLE ONLY roping_db.gbf_results
    ADD CONSTRAINT gbf_results_pkey PRIMARY KEY (source_id);


--
-- Name: horses horses_pkey; Type: CONSTRAINT; Schema: roping_db; Owner: -
--

ALTER TABLE ONLY roping_db.horses
    ADD CONSTRAINT horses_pkey PRIMARY KEY (horse_norm);


--
-- Name: jackpot_events jackpot_events_pkey; Type: CONSTRAINT; Schema: roping_db; Owner: -
--

ALTER TABLE ONLY roping_db.jackpot_events
    ADD CONSTRAINT jackpot_events_pkey PRIMARY KEY (source_id);


--
-- Name: jackpot_results jackpot_results_pkey; Type: CONSTRAINT; Schema: roping_db; Owner: -
--

ALTER TABLE ONLY roping_db.jackpot_results
    ADD CONSTRAINT jackpot_results_pkey PRIMARY KEY (source_id);


--
-- Name: nfr_horses nfr_horses_pkey; Type: CONSTRAINT; Schema: roping_db; Owner: -
--

ALTER TABLE ONLY roping_db.nfr_horses
    ADD CONSTRAINT nfr_horses_pkey PRIMARY KEY (source_id);


--
-- Name: riata_results riata_results_pkey; Type: CONSTRAINT; Schema: roping_db; Owner: -
--

ALTER TABLE ONLY roping_db.riata_results
    ADD CONSTRAINT riata_results_pkey PRIMARY KEY (source_id);


--
-- Name: riata_stallions riata_stallions_pkey; Type: CONSTRAINT; Schema: roping_db; Owner: -
--

ALTER TABLE ONLY roping_db.riata_stallions
    ADD CONSTRAINT riata_stallions_pkey PRIMARY KEY (source_id);


--
-- Name: bbr_results_stage_url; Type: INDEX; Schema: barrel_db; Owner: -
--

CREATE INDEX bbr_results_stage_url ON barrel_db.bbr_results_stage USING btree (source_url);


--
-- Name: hil_key; Type: INDEX; Schema: barrel_db; Owner: -
--

CREATE INDEX hil_key ON barrel_db.horse_incentive_links USING btree (horse_key);


--
-- Name: horsegpt_br_horses_key_prefix; Type: INDEX; Schema: barrel_db; Owner: -
--

CREATE INDEX horsegpt_br_horses_key_prefix ON barrel_db.horses USING btree (horse_key text_pattern_ops);


--
-- Name: horsegpt_br_payouts_horse; Type: INDEX; Schema: barrel_db; Owner: -
--

CREATE INDEX horsegpt_br_payouts_horse ON barrel_db.incentive_payouts USING btree (lower(horse));


--
-- Name: horsegpt_br_payouts_program; Type: INDEX; Schema: barrel_db; Owner: -
--

CREATE INDEX horsegpt_br_payouts_program ON barrel_db.incentive_payouts USING btree (program_slug);


--
-- Name: horsegpt_br_payouts_sire; Type: INDEX; Schema: barrel_db; Owner: -
--

CREATE INDEX horsegpt_br_payouts_sire ON barrel_db.incentive_payouts USING btree (lower(sire));


--
-- Name: horsegpt_br_results_event; Type: INDEX; Schema: barrel_db; Owner: -
--

CREATE INDEX horsegpt_br_results_event ON barrel_db.results USING btree (source_event_id);


--
-- Name: horsegpt_br_results_horse; Type: INDEX; Schema: barrel_db; Owner: -
--

CREATE INDEX horsegpt_br_results_horse ON barrel_db.results USING btree (horse_key);


--
-- Name: horsegpt_br_results_rider; Type: INDEX; Schema: barrel_db; Owner: -
--

CREATE INDEX horsegpt_br_results_rider ON barrel_db.results USING btree (rider_key);


--
-- Name: horsegpt_br_results_sire; Type: INDEX; Schema: barrel_db; Owner: -
--

CREATE INDEX horsegpt_br_results_sire ON barrel_db.results USING btree (lower(sire));


--
-- Name: horsegpt_br_results_url; Type: INDEX; Schema: barrel_db; Owner: -
--

CREATE INDEX horsegpt_br_results_url ON barrel_db.results USING btree (source_url);


--
-- Name: horsegpt_br_riders_key_prefix; Type: INDEX; Schema: barrel_db; Owner: -
--

CREATE INDEX horsegpt_br_riders_key_prefix ON barrel_db.riders USING btree (rider_key text_pattern_ops);


--
-- Name: horses_key; Type: INDEX; Schema: barrel_db; Owner: -
--

CREATE INDEX horses_key ON barrel_db.horses USING btree (horse_key);


--
-- Name: xsource_drop_s_r_t_idx; Type: INDEX; Schema: barrel_db; Owner: -
--

CREATE INDEX xsource_drop_s_r_t_idx ON barrel_db.xsource_drop USING btree (s, r, t);


--
-- Name: event_classes_event_id_idx; Type: INDEX; Schema: equine_db; Owner: -
--

CREATE INDEX event_classes_event_id_idx ON equine_db.event_classes USING btree (event_id);


--
-- Name: horsegpt_eq_events_start; Type: INDEX; Schema: equine_db; Owner: -
--

CREATE INDEX horsegpt_eq_events_start ON equine_db.events USING btree (start_date DESC);


--
-- Name: horsegpt_eq_horses_name_prefix; Type: INDEX; Schema: equine_db; Owner: -
--

CREATE INDEX horsegpt_eq_horses_name_prefix ON equine_db.horses USING btree (name_norm text_pattern_ops);


--
-- Name: horsegpt_eq_horses_sire; Type: INDEX; Schema: equine_db; Owner: -
--

CREATE INDEX horsegpt_eq_horses_sire ON equine_db.horses USING btree (lower(sire_name));


--
-- Name: horsegpt_eq_people_name_prefix; Type: INDEX; Schema: equine_db; Owner: -
--

CREATE INDEX horsegpt_eq_people_name_prefix ON equine_db.people USING btree (name_norm text_pattern_ops);


--
-- Name: horses_name_norm_idx; Type: INDEX; Schema: equine_db; Owner: -
--

CREATE INDEX horses_name_norm_idx ON equine_db.horses USING btree (name_norm);


--
-- Name: people_name_norm_idx; Type: INDEX; Schema: equine_db; Owner: -
--

CREATE INDEX people_name_norm_idx ON equine_db.people USING btree (name_norm);


--
-- Name: results_discipline_id_idx; Type: INDEX; Schema: equine_db; Owner: -
--

CREATE INDEX results_discipline_id_idx ON equine_db.results USING btree (discipline_id);


--
-- Name: results_event_class_id_idx; Type: INDEX; Schema: equine_db; Owner: -
--

CREATE INDEX results_event_class_id_idx ON equine_db.results USING btree (event_class_id);


--
-- Name: results_event_id_idx; Type: INDEX; Schema: equine_db; Owner: -
--

CREATE INDEX results_event_id_idx ON equine_db.results USING btree (event_id);


--
-- Name: results_horse_id_idx; Type: INDEX; Schema: equine_db; Owner: -
--

CREATE INDEX results_horse_id_idx ON equine_db.results USING btree (horse_id);


--
-- Name: results_rider_id_idx; Type: INDEX; Schema: equine_db; Owner: -
--

CREATE INDEX results_rider_id_idx ON equine_db.results USING btree (rider_id);


--
-- Name: businesses_breeds_idx; Type: INDEX; Schema: horsegpt_read; Owner: -
--

CREATE INDEX businesses_breeds_idx ON horsegpt_read.businesses USING gin (breeds) WHERE (NOT hidden);


--
-- Name: businesses_city_lower_idx; Type: INDEX; Schema: horsegpt_read; Owner: -
--

CREATE INDEX businesses_city_lower_idx ON horsegpt_read.businesses USING btree (lower(COALESCE(city, ''::text))) WHERE (NOT hidden);


--
-- Name: businesses_disc_idx; Type: INDEX; Schema: horsegpt_read; Owner: -
--

CREATE INDEX businesses_disc_idx ON horsegpt_read.businesses USING gin (disciplines) WHERE (NOT hidden);


--
-- Name: businesses_disciplines_idx; Type: INDEX; Schema: horsegpt_read; Owner: -
--

CREATE INDEX businesses_disciplines_idx ON horsegpt_read.businesses USING gin (disciplines) WHERE (NOT hidden);


--
-- Name: businesses_kind_idx; Type: INDEX; Schema: horsegpt_read; Owner: -
--

CREATE INDEX businesses_kind_idx ON horsegpt_read.businesses USING btree (page_kind) WHERE (NOT hidden);


--
-- Name: businesses_latlng_idx; Type: INDEX; Schema: horsegpt_read; Owner: -
--

CREATE INDEX businesses_latlng_idx ON horsegpt_read.businesses USING btree (lat, lng) WHERE ((NOT hidden) AND (lat IS NOT NULL));


--
-- Name: businesses_list_order_idx; Type: INDEX; Schema: horsegpt_read; Owner: -
--

CREATE INDEX businesses_list_order_idx ON horsegpt_read.businesses USING btree (closed, ((listing_group = 'equine'::text)) DESC, name, listing_id) INCLUDE (listing_group) WHERE (NOT hidden);


--
-- Name: businesses_main_type_idx; Type: INDEX; Schema: horsegpt_read; Owner: -
--

CREATE INDEX businesses_main_type_idx ON horsegpt_read.businesses USING btree (main_type) WHERE (NOT hidden);


--
-- Name: businesses_name_trgm; Type: INDEX; Schema: horsegpt_read; Owner: -
--

CREATE INDEX businesses_name_trgm ON horsegpt_read.businesses USING gin (lower(name) public.gin_trgm_ops) WHERE (NOT hidden);


--
-- Name: businesses_services_idx; Type: INDEX; Schema: horsegpt_read; Owner: -
--

CREATE INDEX businesses_services_idx ON horsegpt_read.businesses USING gin (services) WHERE (NOT hidden);


--
-- Name: businesses_state_idx; Type: INDEX; Schema: horsegpt_read; Owner: -
--

CREATE INDEX businesses_state_idx ON horsegpt_read.businesses USING btree (state, lower(name)) WHERE (NOT hidden);


--
-- Name: businesses_type_tags_idx; Type: INDEX; Schema: horsegpt_read; Owner: -
--

CREATE INDEX businesses_type_tags_idx ON horsegpt_read.businesses USING gin (type_tags) WHERE (NOT hidden);


--
-- Name: claim_contacts_name_idx; Type: INDEX; Schema: horsegpt_read; Owner: -
--

CREATE INDEX claim_contacts_name_idx ON horsegpt_read.claim_contacts USING btree (name_norm);


--
-- Name: ent_archive_slug_idx; Type: INDEX; Schema: horsegpt_read; Owner: -
--

CREATE INDEX ent_archive_slug_idx ON horsegpt_read.ent_archive USING btree (slug);


--
-- Name: ent_horse_dam; Type: INDEX; Schema: horsegpt_read; Owner: -
--

CREATE INDEX ent_horse_dam ON horsegpt_read.ent_horse USING btree (dam_slug) WHERE (dam_slug IS NOT NULL);


--
-- Name: ent_horse_name_pat; Type: INDEX; Schema: horsegpt_read; Owner: -
--

CREATE INDEX ent_horse_name_pat ON horsegpt_read.ent_horse USING btree (name_norm text_pattern_ops);


--
-- Name: ent_horse_name_trgm; Type: INDEX; Schema: horsegpt_read; Owner: -
--

CREATE INDEX ent_horse_name_trgm ON horsegpt_read.ent_horse USING gin (name_norm public.gin_trgm_ops);


--
-- Name: ent_horse_sire; Type: INDEX; Schema: horsegpt_read; Owner: -
--

CREATE INDEX ent_horse_sire ON horsegpt_read.ent_horse USING btree (sire_slug) WHERE (sire_slug IS NOT NULL);


--
-- Name: ent_hp_horse; Type: INDEX; Schema: horsegpt_read; Owner: -
--

CREATE INDEX ent_hp_horse ON horsegpt_read.ent_horse_person USING btree (horse_slug);


--
-- Name: ent_hp_person; Type: INDEX; Schema: horsegpt_read; Owner: -
--

CREATE INDEX ent_hp_person ON horsegpt_read.ent_horse_person USING btree (person_slug);


--
-- Name: ent_maybe_same_b; Type: INDEX; Schema: horsegpt_read; Owner: -
--

CREATE INDEX ent_maybe_same_b ON horsegpt_read.ent_maybe_same USING btree (kind, slug_b);


--
-- Name: ent_maybe_same_status; Type: INDEX; Schema: horsegpt_read; Owner: -
--

CREATE INDEX ent_maybe_same_status ON horsegpt_read.ent_maybe_same USING btree (status, score DESC);


--
-- Name: ent_person_name_pat; Type: INDEX; Schema: horsegpt_read; Owner: -
--

CREATE INDEX ent_person_name_pat ON horsegpt_read.ent_person USING btree (name_norm text_pattern_ops);


--
-- Name: ent_person_name_trgm; Type: INDEX; Schema: horsegpt_read; Owner: -
--

CREATE INDEX ent_person_name_trgm ON horsegpt_read.ent_person USING gin (name_norm public.gin_trgm_ops);


--
-- Name: ent_person_roles; Type: INDEX; Schema: horsegpt_read; Owner: -
--

CREATE INDEX ent_person_roles ON horsegpt_read.ent_person USING gin (roles);


--
-- Name: ent_sale_horse; Type: INDEX; Schema: horsegpt_read; Owner: -
--

CREATE INDEX ent_sale_horse ON horsegpt_read.ent_sale USING btree (horse_slug);


--
-- Name: horsegpt_read_barrel_events_date; Type: INDEX; Schema: horsegpt_read; Owner: -
--

CREATE INDEX horsegpt_read_barrel_events_date ON horsegpt_read.barrel_events USING btree (start_date DESC);


--
-- Name: horsegpt_read_barrel_events_name; Type: INDEX; Schema: horsegpt_read; Owner: -
--

CREATE INDEX horsegpt_read_barrel_events_name ON horsegpt_read.barrel_events USING btree (lower(name) text_pattern_ops);


--
-- Name: listing_admin_log_listing_idx; Type: INDEX; Schema: horsegpt_read; Owner: -
--

CREATE INDEX listing_admin_log_listing_idx ON horsegpt_read.listing_admin_log USING btree (listing_id, at DESC);


--
-- Name: listing_merge_keep_idx; Type: INDEX; Schema: horsegpt_read; Owner: -
--

CREATE INDEX listing_merge_keep_idx ON horsegpt_read.listing_merge USING btree (keep_id);


--
-- Name: w4_enrollments_rid; Type: INDEX; Schema: horsegpt_read; Owner: -
--

CREATE UNIQUE INDEX w4_enrollments_rid ON horsegpt_read.w4_enrollments USING btree (rid);


--
-- Name: w4_enrollments_skey; Type: INDEX; Schema: horsegpt_read; Owner: -
--

CREATE INDEX w4_enrollments_skey ON horsegpt_read.w4_enrollments USING btree (skey);


--
-- Name: w4_foals_hkey; Type: INDEX; Schema: horsegpt_read; Owner: -
--

CREATE INDEX w4_foals_hkey ON horsegpt_read.w4_foals USING btree (hkey);


--
-- Name: w4_foals_rid; Type: INDEX; Schema: horsegpt_read; Owner: -
--

CREATE UNIQUE INDEX w4_foals_rid ON horsegpt_read.w4_foals USING btree (rid);


--
-- Name: w4_payouts_hkey; Type: INDEX; Schema: horsegpt_read; Owner: -
--

CREATE INDEX w4_payouts_hkey ON horsegpt_read.w4_payouts USING btree (hkey);


--
-- Name: w4_payouts_rid; Type: INDEX; Schema: horsegpt_read; Owner: -
--

CREATE UNIQUE INDEX w4_payouts_rid ON horsegpt_read.w4_payouts USING btree (rid);


--
-- Name: w4_program_discipline_pk; Type: INDEX; Schema: horsegpt_read; Owner: -
--

CREATE UNIQUE INDEX w4_program_discipline_pk ON horsegpt_read.w4_program_discipline USING btree (program_slug);


--
-- Name: w4_program_stats_pk; Type: INDEX; Schema: horsegpt_read; Owner: -
--

CREATE UNIQUE INDEX w4_program_stats_pk ON horsegpt_read.w4_program_stats USING btree (program_slug);


--
-- Name: w4_sale_catalogs_rid; Type: INDEX; Schema: horsegpt_read; Owner: -
--

CREATE UNIQUE INDEX w4_sale_catalogs_rid ON horsegpt_read.w4_sale_catalogs USING btree (rid);


--
-- Name: horsegpt_pr_contestants_name; Type: INDEX; Schema: prca_db; Owner: -
--

CREATE INDEX horsegpt_pr_contestants_name ON prca_db.api_contestants USING btree (lower(contestant_name) text_pattern_ops);


--
-- Name: horsegpt_pr_hist_contestant; Type: INDEX; Schema: prca_db; Owner: -
--

CREATE INDEX horsegpt_pr_hist_contestant ON prca_db.history_results USING btree (contestant_id);


--
-- Name: horsegpt_pr_hist_rodeo; Type: INDEX; Schema: prca_db; Owner: -
--

CREATE INDEX horsegpt_pr_hist_rodeo ON prca_db.history_results USING btree (rodeo_id);


--
-- Name: horsegpt_pr_runs_contestant; Type: INDEX; Schema: prca_db; Owner: -
--

CREATE INDEX horsegpt_pr_runs_contestant ON prca_db.runs USING btree (contestant_id);


--
-- Name: horsegpt_pr_runs_rodeo; Type: INDEX; Schema: prca_db; Owner: -
--

CREATE INDEX horsegpt_pr_runs_rodeo ON prca_db.runs USING btree (rodeo_id);


--
-- Name: associations associations_audit; Type: TRIGGER; Schema: equine_db; Owner: -
--

CREATE TRIGGER associations_audit AFTER DELETE OR UPDATE ON equine_db.associations FOR EACH ROW EXECUTE FUNCTION equine_db.audit();


--
-- Name: audit_log audit_log_no_change; Type: TRIGGER; Schema: equine_db; Owner: -
--

CREATE TRIGGER audit_log_no_change BEFORE DELETE OR UPDATE ON equine_db.audit_log FOR EACH ROW EXECUTE FUNCTION equine_db.block_audit_change();


--
-- Name: class_types class_types_audit; Type: TRIGGER; Schema: equine_db; Owner: -
--

CREATE TRIGGER class_types_audit AFTER DELETE OR UPDATE ON equine_db.class_types FOR EACH ROW EXECUTE FUNCTION equine_db.audit();


--
-- Name: contribution_votes contribution_votes_audit; Type: TRIGGER; Schema: equine_db; Owner: -
--

CREATE TRIGGER contribution_votes_audit AFTER DELETE OR UPDATE ON equine_db.contribution_votes FOR EACH ROW EXECUTE FUNCTION equine_db.audit();


--
-- Name: contributions contributions_audit; Type: TRIGGER; Schema: equine_db; Owner: -
--

CREATE TRIGGER contributions_audit AFTER DELETE OR UPDATE ON equine_db.contributions FOR EACH ROW EXECUTE FUNCTION equine_db.audit();


--
-- Name: contributor_reputation contributor_reputation_audit; Type: TRIGGER; Schema: equine_db; Owner: -
--

CREATE TRIGGER contributor_reputation_audit AFTER DELETE OR UPDATE ON equine_db.contributor_reputation FOR EACH ROW EXECUTE FUNCTION equine_db.audit();


--
-- Name: disciplines disciplines_audit; Type: TRIGGER; Schema: equine_db; Owner: -
--

CREATE TRIGGER disciplines_audit AFTER DELETE OR UPDATE ON equine_db.disciplines FOR EACH ROW EXECUTE FUNCTION equine_db.audit();


--
-- Name: events events_audit; Type: TRIGGER; Schema: equine_db; Owner: -
--

CREATE TRIGGER events_audit AFTER DELETE OR UPDATE ON equine_db.events FOR EACH ROW EXECUTE FUNCTION equine_db.audit();


--
-- Name: evidence evidence_audit; Type: TRIGGER; Schema: equine_db; Owner: -
--

CREATE TRIGGER evidence_audit AFTER DELETE OR UPDATE ON equine_db.evidence FOR EACH ROW EXECUTE FUNCTION equine_db.audit();


--
-- Name: field_defs field_defs_audit; Type: TRIGGER; Schema: equine_db; Owner: -
--

CREATE TRIGGER field_defs_audit AFTER DELETE OR UPDATE ON equine_db.field_defs FOR EACH ROW EXECUTE FUNCTION equine_db.audit();


--
-- Name: horses horses_audit; Type: TRIGGER; Schema: equine_db; Owner: -
--

CREATE TRIGGER horses_audit AFTER DELETE OR UPDATE ON equine_db.horses FOR EACH ROW EXECUTE FUNCTION equine_db.audit();


--
-- Name: people people_audit; Type: TRIGGER; Schema: equine_db; Owner: -
--

CREATE TRIGGER people_audit AFTER DELETE OR UPDATE ON equine_db.people FOR EACH ROW EXECUTE FUNCTION equine_db.audit();


--
-- Name: programs programs_audit; Type: TRIGGER; Schema: equine_db; Owner: -
--

CREATE TRIGGER programs_audit AFTER DELETE OR UPDATE ON equine_db.programs FOR EACH ROW EXECUTE FUNCTION equine_db.audit();


--
-- Name: results results_audit; Type: TRIGGER; Schema: equine_db; Owner: -
--

CREATE TRIGGER results_audit AFTER DELETE OR UPDATE ON equine_db.results FOR EACH ROW EXECUTE FUNCTION equine_db.audit();


--
-- Name: track_stats track_stats_audit; Type: TRIGGER; Schema: equine_db; Owner: -
--

CREATE TRIGGER track_stats_audit AFTER DELETE OR UPDATE ON equine_db.track_stats FOR EACH ROW EXECUTE FUNCTION equine_db.audit();


--
-- Name: businesses businesses_facets_refresh; Type: TRIGGER; Schema: horsegpt_read; Owner: -
--

CREATE TRIGGER businesses_facets_refresh AFTER INSERT OR DELETE OR UPDATE OR TRUNCATE ON horsegpt_read.businesses FOR EACH STATEMENT EXECUTE FUNCTION horsegpt_read.businesses_facets_trg();


--
-- Name: associations associations_merged_into_fkey; Type: FK CONSTRAINT; Schema: equine_db; Owner: -
--

ALTER TABLE ONLY equine_db.associations
    ADD CONSTRAINT associations_merged_into_fkey FOREIGN KEY (merged_into) REFERENCES equine_db.associations(id);


--
-- Name: class_types class_types_association_id_fkey; Type: FK CONSTRAINT; Schema: equine_db; Owner: -
--

ALTER TABLE ONLY equine_db.class_types
    ADD CONSTRAINT class_types_association_id_fkey FOREIGN KEY (association_id) REFERENCES equine_db.associations(id);


--
-- Name: class_types class_types_discipline_id_fkey; Type: FK CONSTRAINT; Schema: equine_db; Owner: -
--

ALTER TABLE ONLY equine_db.class_types
    ADD CONSTRAINT class_types_discipline_id_fkey FOREIGN KEY (discipline_id) REFERENCES equine_db.disciplines(id);


--
-- Name: class_types class_types_merged_into_fkey; Type: FK CONSTRAINT; Schema: equine_db; Owner: -
--

ALTER TABLE ONLY equine_db.class_types
    ADD CONSTRAINT class_types_merged_into_fkey FOREIGN KEY (merged_into) REFERENCES equine_db.class_types(id);


--
-- Name: contribution_votes contribution_votes_contribution_id_fkey; Type: FK CONSTRAINT; Schema: equine_db; Owner: -
--

ALTER TABLE ONLY equine_db.contribution_votes
    ADD CONSTRAINT contribution_votes_contribution_id_fkey FOREIGN KEY (contribution_id) REFERENCES equine_db.contributions(id);


--
-- Name: disciplines disciplines_merged_into_fkey; Type: FK CONSTRAINT; Schema: equine_db; Owner: -
--

ALTER TABLE ONLY equine_db.disciplines
    ADD CONSTRAINT disciplines_merged_into_fkey FOREIGN KEY (merged_into) REFERENCES equine_db.disciplines(id);


--
-- Name: disciplines disciplines_parent_id_fkey; Type: FK CONSTRAINT; Schema: equine_db; Owner: -
--

ALTER TABLE ONLY equine_db.disciplines
    ADD CONSTRAINT disciplines_parent_id_fkey FOREIGN KEY (parent_id) REFERENCES equine_db.disciplines(id);


--
-- Name: event_classes event_classes_class_type_id_fkey; Type: FK CONSTRAINT; Schema: equine_db; Owner: -
--

ALTER TABLE ONLY equine_db.event_classes
    ADD CONSTRAINT event_classes_class_type_id_fkey FOREIGN KEY (class_type_id) REFERENCES equine_db.class_types(id);


--
-- Name: event_classes event_classes_discipline_id_fkey; Type: FK CONSTRAINT; Schema: equine_db; Owner: -
--

ALTER TABLE ONLY equine_db.event_classes
    ADD CONSTRAINT event_classes_discipline_id_fkey FOREIGN KEY (discipline_id) REFERENCES equine_db.disciplines(id);


--
-- Name: event_classes event_classes_event_id_fkey; Type: FK CONSTRAINT; Schema: equine_db; Owner: -
--

ALTER TABLE ONLY equine_db.event_classes
    ADD CONSTRAINT event_classes_event_id_fkey FOREIGN KEY (event_id) REFERENCES equine_db.events(id);


--
-- Name: events events_association_id_fkey; Type: FK CONSTRAINT; Schema: equine_db; Owner: -
--

ALTER TABLE ONLY equine_db.events
    ADD CONSTRAINT events_association_id_fkey FOREIGN KEY (association_id) REFERENCES equine_db.associations(id);


--
-- Name: events events_program_id_fkey; Type: FK CONSTRAINT; Schema: equine_db; Owner: -
--

ALTER TABLE ONLY equine_db.events
    ADD CONSTRAINT events_program_id_fkey FOREIGN KEY (program_id) REFERENCES equine_db.programs(id);


--
-- Name: events events_source_id_fkey; Type: FK CONSTRAINT; Schema: equine_db; Owner: -
--

ALTER TABLE ONLY equine_db.events
    ADD CONSTRAINT events_source_id_fkey FOREIGN KEY (source_id) REFERENCES equine_db.sources(id);


--
-- Name: field_defs field_defs_discipline_id_fkey; Type: FK CONSTRAINT; Schema: equine_db; Owner: -
--

ALTER TABLE ONLY equine_db.field_defs
    ADD CONSTRAINT field_defs_discipline_id_fkey FOREIGN KEY (discipline_id) REFERENCES equine_db.disciplines(id);


--
-- Name: horse_names horse_names_horse_id_fkey; Type: FK CONSTRAINT; Schema: equine_db; Owner: -
--

ALTER TABLE ONLY equine_db.horse_names
    ADD CONSTRAINT horse_names_horse_id_fkey FOREIGN KEY (horse_id) REFERENCES equine_db.horses(id);


--
-- Name: horse_names horse_names_source_id_fkey; Type: FK CONSTRAINT; Schema: equine_db; Owner: -
--

ALTER TABLE ONLY equine_db.horse_names
    ADD CONSTRAINT horse_names_source_id_fkey FOREIGN KEY (source_id) REFERENCES equine_db.sources(id);


--
-- Name: horses horses_dam_id_fkey; Type: FK CONSTRAINT; Schema: equine_db; Owner: -
--

ALTER TABLE ONLY equine_db.horses
    ADD CONSTRAINT horses_dam_id_fkey FOREIGN KEY (dam_id) REFERENCES equine_db.horses(id);


--
-- Name: horses horses_merged_into_fkey; Type: FK CONSTRAINT; Schema: equine_db; Owner: -
--

ALTER TABLE ONLY equine_db.horses
    ADD CONSTRAINT horses_merged_into_fkey FOREIGN KEY (merged_into) REFERENCES equine_db.horses(id);


--
-- Name: horses horses_sire_id_fkey; Type: FK CONSTRAINT; Schema: equine_db; Owner: -
--

ALTER TABLE ONLY equine_db.horses
    ADD CONSTRAINT horses_sire_id_fkey FOREIGN KEY (sire_id) REFERENCES equine_db.horses(id);


--
-- Name: people people_merged_into_fkey; Type: FK CONSTRAINT; Schema: equine_db; Owner: -
--

ALTER TABLE ONLY equine_db.people
    ADD CONSTRAINT people_merged_into_fkey FOREIGN KEY (merged_into) REFERENCES equine_db.people(id);


--
-- Name: program_horses program_horses_horse_id_fkey; Type: FK CONSTRAINT; Schema: equine_db; Owner: -
--

ALTER TABLE ONLY equine_db.program_horses
    ADD CONSTRAINT program_horses_horse_id_fkey FOREIGN KEY (horse_id) REFERENCES equine_db.horses(id);


--
-- Name: program_horses program_horses_program_id_fkey; Type: FK CONSTRAINT; Schema: equine_db; Owner: -
--

ALTER TABLE ONLY equine_db.program_horses
    ADD CONSTRAINT program_horses_program_id_fkey FOREIGN KEY (program_id) REFERENCES equine_db.programs(id);


--
-- Name: program_horses program_horses_source_id_fkey; Type: FK CONSTRAINT; Schema: equine_db; Owner: -
--

ALTER TABLE ONLY equine_db.program_horses
    ADD CONSTRAINT program_horses_source_id_fkey FOREIGN KEY (source_id) REFERENCES equine_db.sources(id);


--
-- Name: programs programs_association_id_fkey; Type: FK CONSTRAINT; Schema: equine_db; Owner: -
--

ALTER TABLE ONLY equine_db.programs
    ADD CONSTRAINT programs_association_id_fkey FOREIGN KEY (association_id) REFERENCES equine_db.associations(id);


--
-- Name: programs programs_merged_into_fkey; Type: FK CONSTRAINT; Schema: equine_db; Owner: -
--

ALTER TABLE ONLY equine_db.programs
    ADD CONSTRAINT programs_merged_into_fkey FOREIGN KEY (merged_into) REFERENCES equine_db.programs(id);


--
-- Name: results results_breeder_id_fkey; Type: FK CONSTRAINT; Schema: equine_db; Owner: -
--

ALTER TABLE ONLY equine_db.results
    ADD CONSTRAINT results_breeder_id_fkey FOREIGN KEY (breeder_id) REFERENCES equine_db.people(id);


--
-- Name: results results_discipline_id_fkey; Type: FK CONSTRAINT; Schema: equine_db; Owner: -
--

ALTER TABLE ONLY equine_db.results
    ADD CONSTRAINT results_discipline_id_fkey FOREIGN KEY (discipline_id) REFERENCES equine_db.disciplines(id);


--
-- Name: results results_event_class_id_fkey; Type: FK CONSTRAINT; Schema: equine_db; Owner: -
--

ALTER TABLE ONLY equine_db.results
    ADD CONSTRAINT results_event_class_id_fkey FOREIGN KEY (event_class_id) REFERENCES equine_db.event_classes(id);


--
-- Name: results results_event_id_fkey; Type: FK CONSTRAINT; Schema: equine_db; Owner: -
--

ALTER TABLE ONLY equine_db.results
    ADD CONSTRAINT results_event_id_fkey FOREIGN KEY (event_id) REFERENCES equine_db.events(id);


--
-- Name: results results_horse_id_fkey; Type: FK CONSTRAINT; Schema: equine_db; Owner: -
--

ALTER TABLE ONLY equine_db.results
    ADD CONSTRAINT results_horse_id_fkey FOREIGN KEY (horse_id) REFERENCES equine_db.horses(id);


--
-- Name: results results_owner_id_fkey; Type: FK CONSTRAINT; Schema: equine_db; Owner: -
--

ALTER TABLE ONLY equine_db.results
    ADD CONSTRAINT results_owner_id_fkey FOREIGN KEY (owner_id) REFERENCES equine_db.people(id);


--
-- Name: results results_rider_id_fkey; Type: FK CONSTRAINT; Schema: equine_db; Owner: -
--

ALTER TABLE ONLY equine_db.results
    ADD CONSTRAINT results_rider_id_fkey FOREIGN KEY (rider_id) REFERENCES equine_db.people(id);


--
-- Name: results results_source_id_fkey; Type: FK CONSTRAINT; Schema: equine_db; Owner: -
--

ALTER TABLE ONLY equine_db.results
    ADD CONSTRAINT results_source_id_fkey FOREIGN KEY (source_id) REFERENCES equine_db.sources(id);


--
-- Name: results results_trainer_id_fkey; Type: FK CONSTRAINT; Schema: equine_db; Owner: -
--

ALTER TABLE ONLY equine_db.results
    ADD CONSTRAINT results_trainer_id_fkey FOREIGN KEY (trainer_id) REFERENCES equine_db.people(id);


--
-- Name: sales sales_horse_id_fkey; Type: FK CONSTRAINT; Schema: equine_db; Owner: -
--

ALTER TABLE ONLY equine_db.sales
    ADD CONSTRAINT sales_horse_id_fkey FOREIGN KEY (horse_id) REFERENCES equine_db.horses(id);


--
-- Name: sales sales_program_id_fkey; Type: FK CONSTRAINT; Schema: equine_db; Owner: -
--

ALTER TABLE ONLY equine_db.sales
    ADD CONSTRAINT sales_program_id_fkey FOREIGN KEY (program_id) REFERENCES equine_db.programs(id);


--
-- Name: sales sales_source_id_fkey; Type: FK CONSTRAINT; Schema: equine_db; Owner: -
--

ALTER TABLE ONLY equine_db.sales
    ADD CONSTRAINT sales_source_id_fkey FOREIGN KEY (source_id) REFERENCES equine_db.sources(id);


--
-- Name: track_stats track_stats_source_id_fkey; Type: FK CONSTRAINT; Schema: equine_db; Owner: -
--

ALTER TABLE ONLY equine_db.track_stats
    ADD CONSTRAINT track_stats_source_id_fkey FOREIGN KEY (source_id) REFERENCES equine_db.sources(id);


--
-- Name: bhn_top_placings; Type: ROW SECURITY; Schema: barrel_db; Owner: -
--

ALTER TABLE barrel_db.bhn_top_placings ENABLE ROW LEVEL SECURITY;

--
-- Name: dc2025_sheet_rows; Type: ROW SECURITY; Schema: barrel_db; Owner: -
--

ALTER TABLE barrel_db.dc2025_sheet_rows ENABLE ROW LEVEL SECURITY;

--
-- Name: ebr_combined_cols; Type: ROW SECURITY; Schema: barrel_db; Owner: -
--

ALTER TABLE barrel_db.ebr_combined_cols ENABLE ROW LEVEL SECURITY;

--
-- Name: ebr_combined_results; Type: ROW SECURITY; Schema: barrel_db; Owner: -
--

ALTER TABLE barrel_db.ebr_combined_results ENABLE ROW LEVEL SECURITY;

--
-- Name: ebr_csv_results; Type: ROW SECURITY; Schema: barrel_db; Owner: -
--

ALTER TABLE barrel_db.ebr_csv_results ENABLE ROW LEVEL SECURITY;

--
-- Name: ebr_gs_results; Type: ROW SECURITY; Schema: barrel_db; Owner: -
--

ALTER TABLE barrel_db.ebr_gs_results ENABLE ROW LEVEL SECURITY;

--
-- Name: ebr_missing_results; Type: ROW SECURITY; Schema: barrel_db; Owner: -
--

ALTER TABLE barrel_db.ebr_missing_results ENABLE ROW LEVEL SECURITY;

--
-- Name: horse_incentive_links; Type: ROW SECURITY; Schema: barrel_db; Owner: -
--

ALTER TABLE barrel_db.horse_incentive_links ENABLE ROW LEVEL SECURITY;

--
-- Name: horses; Type: ROW SECURITY; Schema: barrel_db; Owner: -
--

ALTER TABLE barrel_db.horses ENABLE ROW LEVEL SECURITY;

--
-- Name: incentive_events; Type: ROW SECURITY; Schema: barrel_db; Owner: -
--

ALTER TABLE barrel_db.incentive_events ENABLE ROW LEVEL SECURITY;

--
-- Name: incentive_foal_people; Type: ROW SECURITY; Schema: barrel_db; Owner: -
--

ALTER TABLE barrel_db.incentive_foal_people ENABLE ROW LEVEL SECURITY;

--
-- Name: incentive_foals; Type: ROW SECURITY; Schema: barrel_db; Owner: -
--

ALTER TABLE barrel_db.incentive_foals ENABLE ROW LEVEL SECURITY;

--
-- Name: incentive_nominators; Type: ROW SECURITY; Schema: barrel_db; Owner: -
--

ALTER TABLE barrel_db.incentive_nominators ENABLE ROW LEVEL SECURITY;

--
-- Name: incentive_payouts; Type: ROW SECURITY; Schema: barrel_db; Owner: -
--

ALTER TABLE barrel_db.incentive_payouts ENABLE ROW LEVEL SECURITY;

--
-- Name: incentive_rules_fees; Type: ROW SECURITY; Schema: barrel_db; Owner: -
--

ALTER TABLE barrel_db.incentive_rules_fees ENABLE ROW LEVEL SECURITY;

--
-- Name: incentive_stallion_enrollments; Type: ROW SECURITY; Schema: barrel_db; Owner: -
--

ALTER TABLE barrel_db.incentive_stallion_enrollments ENABLE ROW LEVEL SECURITY;

--
-- Name: nbha_show_results; Type: ROW SECURITY; Schema: barrel_db; Owner: -
--

ALTER TABLE barrel_db.nbha_show_results ENABLE ROW LEVEL SECURITY;

--
-- Name: produce_records; Type: ROW SECURITY; Schema: barrel_db; Owner: -
--

ALTER TABLE barrel_db.produce_records ENABLE ROW LEVEL SECURITY;

--
-- Name: public_event_results; Type: ROW SECURITY; Schema: barrel_db; Owner: -
--

ALTER TABLE barrel_db.public_event_results ENABLE ROW LEVEL SECURITY;

--
-- Name: results; Type: ROW SECURITY; Schema: barrel_db; Owner: -
--

ALTER TABLE barrel_db.results ENABLE ROW LEVEL SECURITY;

--
-- Name: riders; Type: ROW SECURITY; Schema: barrel_db; Owner: -
--

ALTER TABLE barrel_db.riders ENABLE ROW LEVEL SECURITY;

--
-- Name: runs; Type: ROW SECURITY; Schema: barrel_db; Owner: -
--

ALTER TABLE barrel_db.runs ENABLE ROW LEVEL SECURITY;

--
-- Name: sale_results; Type: ROW SECURITY; Schema: barrel_db; Owner: -
--

ALTER TABLE barrel_db.sale_results ENABLE ROW LEVEL SECURITY;

--
-- Name: sale_results_fasigtipton; Type: ROW SECURITY; Schema: barrel_db; Owner: -
--

ALTER TABLE barrel_db.sale_results_fasigtipton ENABLE ROW LEVEL SECURITY;

--
-- Name: sale_results_keeneland; Type: ROW SECURITY; Schema: barrel_db; Owner: -
--

ALTER TABLE barrel_db.sale_results_keeneland ENABLE ROW LEVEL SECURITY;

--
-- Name: sire_keys; Type: ROW SECURITY; Schema: barrel_db; Owner: -
--

ALTER TABLE barrel_db.sire_keys ENABLE ROW LEVEL SECURITY;

--
-- Name: stallion_breeding_status; Type: ROW SECURITY; Schema: barrel_db; Owner: -
--

ALTER TABLE barrel_db.stallion_breeding_status ENABLE ROW LEVEL SECURITY;

--
-- Name: stallion_enrollment_conflicts; Type: ROW SECURITY; Schema: barrel_db; Owner: -
--

ALTER TABLE barrel_db.stallion_enrollment_conflicts ENABLE ROW LEVEL SECURITY;

--
-- Name: stallion_incentive_enrollment; Type: ROW SECURITY; Schema: barrel_db; Owner: -
--

ALTER TABLE barrel_db.stallion_incentive_enrollment ENABLE ROW LEVEL SECURITY;

--
-- Name: wpra_placings; Type: ROW SECURITY; Schema: barrel_db; Owner: -
--

ALTER TABLE barrel_db.wpra_placings ENABLE ROW LEVEL SECURITY;

--
-- Name: wpra_world_standings; Type: ROW SECURITY; Schema: barrel_db; Owner: -
--

ALTER TABLE barrel_db.wpra_world_standings ENABLE ROW LEVEL SECURITY;

--
-- Name: xsource_drop; Type: ROW SECURITY; Schema: barrel_db; Owner: -
--

ALTER TABLE barrel_db.xsource_drop ENABLE ROW LEVEL SECURITY;

--
-- Name: associations; Type: ROW SECURITY; Schema: equine_db; Owner: -
--

ALTER TABLE equine_db.associations ENABLE ROW LEVEL SECURITY;

--
-- Name: audit_log; Type: ROW SECURITY; Schema: equine_db; Owner: -
--

ALTER TABLE equine_db.audit_log ENABLE ROW LEVEL SECURITY;

--
-- Name: class_types; Type: ROW SECURITY; Schema: equine_db; Owner: -
--

ALTER TABLE equine_db.class_types ENABLE ROW LEVEL SECURITY;

--
-- Name: contribution_votes; Type: ROW SECURITY; Schema: equine_db; Owner: -
--

ALTER TABLE equine_db.contribution_votes ENABLE ROW LEVEL SECURITY;

--
-- Name: contributions; Type: ROW SECURITY; Schema: equine_db; Owner: -
--

ALTER TABLE equine_db.contributions ENABLE ROW LEVEL SECURITY;

--
-- Name: contributor_reputation; Type: ROW SECURITY; Schema: equine_db; Owner: -
--

ALTER TABLE equine_db.contributor_reputation ENABLE ROW LEVEL SECURITY;

--
-- Name: disciplines; Type: ROW SECURITY; Schema: equine_db; Owner: -
--

ALTER TABLE equine_db.disciplines ENABLE ROW LEVEL SECURITY;

--
-- Name: event_classes; Type: ROW SECURITY; Schema: equine_db; Owner: -
--

ALTER TABLE equine_db.event_classes ENABLE ROW LEVEL SECURITY;

--
-- Name: events; Type: ROW SECURITY; Schema: equine_db; Owner: -
--

ALTER TABLE equine_db.events ENABLE ROW LEVEL SECURITY;

--
-- Name: evidence; Type: ROW SECURITY; Schema: equine_db; Owner: -
--

ALTER TABLE equine_db.evidence ENABLE ROW LEVEL SECURITY;

--
-- Name: field_defs; Type: ROW SECURITY; Schema: equine_db; Owner: -
--

ALTER TABLE equine_db.field_defs ENABLE ROW LEVEL SECURITY;

--
-- Name: horse_names; Type: ROW SECURITY; Schema: equine_db; Owner: -
--

ALTER TABLE equine_db.horse_names ENABLE ROW LEVEL SECURITY;

--
-- Name: horses; Type: ROW SECURITY; Schema: equine_db; Owner: -
--

ALTER TABLE equine_db.horses ENABLE ROW LEVEL SECURITY;

--
-- Name: people; Type: ROW SECURITY; Schema: equine_db; Owner: -
--

ALTER TABLE equine_db.people ENABLE ROW LEVEL SECURITY;

--
-- Name: program_horses; Type: ROW SECURITY; Schema: equine_db; Owner: -
--

ALTER TABLE equine_db.program_horses ENABLE ROW LEVEL SECURITY;

--
-- Name: programs; Type: ROW SECURITY; Schema: equine_db; Owner: -
--

ALTER TABLE equine_db.programs ENABLE ROW LEVEL SECURITY;

--
-- Name: results; Type: ROW SECURITY; Schema: equine_db; Owner: -
--

ALTER TABLE equine_db.results ENABLE ROW LEVEL SECURITY;

--
-- Name: sales; Type: ROW SECURITY; Schema: equine_db; Owner: -
--

ALTER TABLE equine_db.sales ENABLE ROW LEVEL SECURITY;

--
-- Name: sources; Type: ROW SECURITY; Schema: equine_db; Owner: -
--

ALTER TABLE equine_db.sources ENABLE ROW LEVEL SECURITY;

--
-- Name: track_stats; Type: ROW SECURITY; Schema: equine_db; Owner: -
--

ALTER TABLE equine_db.track_stats ENABLE ROW LEVEL SECURITY;

--
-- Name: access; Type: ROW SECURITY; Schema: horsegpt_read; Owner: -
--

ALTER TABLE horsegpt_read.access ENABLE ROW LEVEL SECURITY;

--
-- Name: barrel_events; Type: ROW SECURITY; Schema: horsegpt_read; Owner: -
--

ALTER TABLE horsegpt_read.barrel_events ENABLE ROW LEVEL SECURITY;

--
-- Name: business_facet_counts; Type: ROW SECURITY; Schema: horsegpt_read; Owner: -
--

ALTER TABLE horsegpt_read.business_facet_counts ENABLE ROW LEVEL SECURITY;

--
-- Name: businesses; Type: ROW SECURITY; Schema: horsegpt_read; Owner: -
--

ALTER TABLE horsegpt_read.businesses ENABLE ROW LEVEL SECURITY;

--
-- Name: businesses_bak_20261216c; Type: ROW SECURITY; Schema: horsegpt_read; Owner: -
--

ALTER TABLE horsegpt_read.businesses_bak_20261216c ENABLE ROW LEVEL SECURITY;

--
-- Name: businesses_bak_20261216d; Type: ROW SECURITY; Schema: horsegpt_read; Owner: -
--

ALTER TABLE horsegpt_read.businesses_bak_20261216d ENABLE ROW LEVEL SECURITY;

--
-- Name: businesses_bak_20261216e; Type: ROW SECURITY; Schema: horsegpt_read; Owner: -
--

ALTER TABLE horsegpt_read.businesses_bak_20261216e ENABLE ROW LEVEL SECURITY;

--
-- Name: businesses_bak_20261216g; Type: ROW SECURITY; Schema: horsegpt_read; Owner: -
--

ALTER TABLE horsegpt_read.businesses_bak_20261216g ENABLE ROW LEVEL SECURITY;

--
-- Name: discipline_counts; Type: ROW SECURITY; Schema: horsegpt_read; Owner: -
--

ALTER TABLE horsegpt_read.discipline_counts ENABLE ROW LEVEL SECURITY;

--
-- Name: ent_maybe_same; Type: ROW SECURITY; Schema: horsegpt_read; Owner: -
--

ALTER TABLE horsegpt_read.ent_maybe_same ENABLE ROW LEVEL SECURITY;

--
-- Name: leaderboards; Type: ROW SECURITY; Schema: horsegpt_read; Owner: -
--

ALTER TABLE horsegpt_read.leaderboards ENABLE ROW LEVEL SECURITY;

--
-- Name: listing_admin_log; Type: ROW SECURITY; Schema: horsegpt_read; Owner: -
--

ALTER TABLE horsegpt_read.listing_admin_log ENABLE ROW LEVEL SECURITY;

--
-- Name: listing_google; Type: ROW SECURITY; Schema: horsegpt_read; Owner: -
--

ALTER TABLE horsegpt_read.listing_google ENABLE ROW LEVEL SECURITY;

--
-- Name: listing_merge; Type: ROW SECURITY; Schema: horsegpt_read; Owner: -
--

ALTER TABLE horsegpt_read.listing_merge ENABLE ROW LEVEL SECURITY;

--
-- Name: listing_site; Type: ROW SECURITY; Schema: horsegpt_read; Owner: -
--

ALTER TABLE horsegpt_read.listing_site ENABLE ROW LEVEL SECURITY;

--
-- Name: listing_social_site; Type: ROW SECURITY; Schema: horsegpt_read; Owner: -
--

ALTER TABLE horsegpt_read.listing_social_site ENABLE ROW LEVEL SECURITY;

--
-- Name: listing_type; Type: ROW SECURITY; Schema: horsegpt_read; Owner: -
--

ALTER TABLE horsegpt_read.listing_type ENABLE ROW LEVEL SECURITY;

--
-- Name: prca_season_money; Type: ROW SECURITY; Schema: horsegpt_read; Owner: -
--

ALTER TABLE horsegpt_read.prca_season_money ENABLE ROW LEVEL SECURITY;

--
-- Name: wpra_season_money; Type: ROW SECURITY; Schema: horsegpt_read; Owner: -
--

ALTER TABLE horsegpt_read.wpra_season_money ENABLE ROW LEVEL SECURITY;

--
-- Name: api_contestants; Type: ROW SECURITY; Schema: prca_db; Owner: -
--

ALTER TABLE prca_db.api_contestants ENABLE ROW LEVEL SECURITY;

--
-- Name: api_daysheets; Type: ROW SECURITY; Schema: prca_db; Owner: -
--

ALTER TABLE prca_db.api_daysheets ENABLE ROW LEVEL SECURITY;

--
-- Name: api_performances; Type: ROW SECURITY; Schema: prca_db; Owner: -
--

ALTER TABLE prca_db.api_performances ENABLE ROW LEVEL SECURITY;

--
-- Name: api_results; Type: ROW SECURITY; Schema: prca_db; Owner: -
--

ALTER TABLE prca_db.api_results ENABLE ROW LEVEL SECURITY;

--
-- Name: api_rodeos; Type: ROW SECURITY; Schema: prca_db; Owner: -
--

ALTER TABLE prca_db.api_rodeos ENABLE ROW LEVEL SECURITY;

--
-- Name: api_standings; Type: ROW SECURITY; Schema: prca_db; Owner: -
--

ALTER TABLE prca_db.api_standings ENABLE ROW LEVEL SECURITY;

--
-- Name: entries; Type: ROW SECURITY; Schema: prca_db; Owner: -
--

ALTER TABLE prca_db.entries ENABLE ROW LEVEL SECURITY;

--
-- Name: event_codes; Type: ROW SECURITY; Schema: prca_db; Owner: -
--

ALTER TABLE prca_db.event_codes ENABLE ROW LEVEL SECURITY;

--
-- Name: history_results; Type: ROW SECURITY; Schema: prca_db; Owner: -
--

ALTER TABLE prca_db.history_results ENABLE ROW LEVEL SECURITY;

--
-- Name: payoffs; Type: ROW SECURITY; Schema: prca_db; Owner: -
--

ALTER TABLE prca_db.payoffs ENABLE ROW LEVEL SECURITY;

--
-- Name: rodeos; Type: ROW SECURITY; Schema: prca_db; Owner: -
--

ALTER TABLE prca_db.rodeos ENABLE ROW LEVEL SECURITY;

--
-- Name: runs; Type: ROW SECURITY; Schema: prca_db; Owner: -
--

ALTER TABLE prca_db.runs ENABLE ROW LEVEL SECURITY;

--
-- Name: world_standings; Type: ROW SECURITY; Schema: prca_db; Owner: -
--

ALTER TABLE prca_db.world_standings ENABLE ROW LEVEL SECURITY;

--
-- Name: gbf_elite_stallions; Type: ROW SECURITY; Schema: roping_db; Owner: -
--

ALTER TABLE roping_db.gbf_elite_stallions ENABLE ROW LEVEL SECURITY;

--
-- Name: gbf_results; Type: ROW SECURITY; Schema: roping_db; Owner: -
--

ALTER TABLE roping_db.gbf_results ENABLE ROW LEVEL SECURITY;

--
-- Name: horses; Type: ROW SECURITY; Schema: roping_db; Owner: -
--

ALTER TABLE roping_db.horses ENABLE ROW LEVEL SECURITY;

--
-- Name: incentive_payouts; Type: ROW SECURITY; Schema: roping_db; Owner: -
--

ALTER TABLE roping_db.incentive_payouts ENABLE ROW LEVEL SECURITY;

--
-- Name: jackpot_events; Type: ROW SECURITY; Schema: roping_db; Owner: -
--

ALTER TABLE roping_db.jackpot_events ENABLE ROW LEVEL SECURITY;

--
-- Name: jackpot_results; Type: ROW SECURITY; Schema: roping_db; Owner: -
--

ALTER TABLE roping_db.jackpot_results ENABLE ROW LEVEL SECURITY;

--
-- Name: nfr_horses; Type: ROW SECURITY; Schema: roping_db; Owner: -
--

ALTER TABLE roping_db.nfr_horses ENABLE ROW LEVEL SECURITY;

--
-- Name: nominated_foals; Type: ROW SECURITY; Schema: roping_db; Owner: -
--

ALTER TABLE roping_db.nominated_foals ENABLE ROW LEVEL SECURITY;

--
-- Name: riata_results; Type: ROW SECURITY; Schema: roping_db; Owner: -
--

ALTER TABLE roping_db.riata_results ENABLE ROW LEVEL SECURITY;

--
-- Name: riata_stallions; Type: ROW SECURITY; Schema: roping_db; Owner: -
--

ALTER TABLE roping_db.riata_stallions ENABLE ROW LEVEL SECURITY;

--
-- Name: ropers; Type: ROW SECURITY; Schema: roping_db; Owner: -
--

ALTER TABLE roping_db.ropers ENABLE ROW LEVEL SECURITY;

--
-- Name: stallion_enrollments; Type: ROW SECURITY; Schema: roping_db; Owner: -
--

ALTER TABLE roping_db.stallion_enrollments ENABLE ROW LEVEL SECURITY;

--
-- Name: teams; Type: ROW SECURITY; Schema: roping_db; Owner: -
--

ALTER TABLE roping_db.teams ENABLE ROW LEVEL SECURITY;

--
-- Name: wpra_breakaway; Type: ROW SECURITY; Schema: roping_db; Owner: -
--

ALTER TABLE roping_db.wpra_breakaway ENABLE ROW LEVEL SECURITY;

--
-- Name: FUNCTION audit(); Type: ACL; Schema: equine_db; Owner: -
--

REVOKE ALL ON FUNCTION equine_db.audit() FROM PUBLIC;


--
-- Name: FUNCTION block_audit_change(); Type: ACL; Schema: equine_db; Owner: -
--

REVOKE ALL ON FUNCTION equine_db.block_audit_change() FROM PUBLIC;


--
-- Name: FUNCTION norm(t text); Type: ACL; Schema: equine_db; Owner: -
--

REVOKE ALL ON FUNCTION equine_db.norm(t text) FROM PUBLIC;


--
-- Name: FUNCTION try_date(t text); Type: ACL; Schema: equine_db; Owner: -
--

REVOKE ALL ON FUNCTION equine_db.try_date(t text) FROM PUBLIC;


--
-- Name: FUNCTION try_int(t text); Type: ACL; Schema: equine_db; Owner: -
--

REVOKE ALL ON FUNCTION equine_db.try_int(t text) FROM PUBLIC;


--
-- Name: FUNCTION try_jsonb(t text); Type: ACL; Schema: equine_db; Owner: -
--

REVOKE ALL ON FUNCTION equine_db.try_jsonb(t text) FROM PUBLIC;


--
-- Name: FUNCTION try_money(t text); Type: ACL; Schema: equine_db; Owner: -
--

REVOKE ALL ON FUNCTION equine_db.try_money(t text) FROM PUBLIC;


--
-- Name: FUNCTION try_num(t text); Type: ACL; Schema: equine_db; Owner: -
--

REVOKE ALL ON FUNCTION equine_db.try_num(t text) FROM PUBLIC;


--
-- Name: FUNCTION barrel_dupe(p_platform text, p_rider_key text, p_date text, p_payout numeric); Type: ACL; Schema: horsegpt_read; Owner: -
--

REVOKE ALL ON FUNCTION horsegpt_read.barrel_dupe(p_platform text, p_rider_key text, p_date text, p_payout numeric) FROM PUBLIC;


--
-- Name: FUNCTION business_name_is_person(p_name text); Type: ACL; Schema: horsegpt_read; Owner: -
--

REVOKE ALL ON FUNCTION horsegpt_read.business_name_is_person(p_name text) FROM PUBLIC;


--
-- Name: FUNCTION businesses_facets_trg(); Type: ACL; Schema: horsegpt_read; Owner: -
--

REVOKE ALL ON FUNCTION horsegpt_read.businesses_facets_trg() FROM PUBLIC;


--
-- Name: FUNCTION clean_url(p_url text); Type: ACL; Schema: horsegpt_read; Owner: -
--

REVOKE ALL ON FUNCTION horsegpt_read.clean_url(p_url text) FROM PUBLIC;


--
-- Name: FUNCTION d(p text); Type: ACL; Schema: horsegpt_read; Owner: -
--

REVOKE ALL ON FUNCTION horsegpt_read.d(p text) FROM PUBLIC;


--
-- Name: FUNCTION km(a_lat double precision, a_lng double precision, b_lat double precision, b_lng double precision); Type: ACL; Schema: horsegpt_read; Owner: -
--

REVOKE ALL ON FUNCTION horsegpt_read.km(a_lat double precision, a_lng double precision, b_lat double precision, b_lng double precision) FROM PUBLIC;


--
-- Name: FUNCTION norm_name(p text); Type: ACL; Schema: horsegpt_read; Owner: -
--

REVOKE ALL ON FUNCTION horsegpt_read.norm_name(p text) FROM PUBLIC;


--
-- Name: FUNCTION ok(p_key text); Type: ACL; Schema: horsegpt_read; Owner: -
--

REVOKE ALL ON FUNCTION horsegpt_read.ok(p_key text) FROM PUBLIC;


--
-- Name: FUNCTION ok_admin(p_key text); Type: ACL; Schema: horsegpt_read; Owner: -
--

REVOKE ALL ON FUNCTION horsegpt_read.ok_admin(p_key text) FROM PUBLIC;


--
-- Name: FUNCTION q(p text); Type: ACL; Schema: horsegpt_read; Owner: -
--

REVOKE ALL ON FUNCTION horsegpt_read.q(p text) FROM PUBLIC;


--
-- Name: FUNCTION refresh_business_facets(); Type: ACL; Schema: horsegpt_read; Owner: -
--

REVOKE ALL ON FUNCTION horsegpt_read.refresh_business_facets() FROM PUBLIC;


--
-- Name: FUNCTION refresh_results_coverage(); Type: ACL; Schema: horsegpt_read; Owner: -
--

REVOKE ALL ON FUNCTION horsegpt_read.refresh_results_coverage() FROM PUBLIC;


--
-- Name: FUNCTION refresh_summaries(); Type: ACL; Schema: horsegpt_read; Owner: -
--

REVOKE ALL ON FUNCTION horsegpt_read.refresh_summaries() FROM PUBLIC;


--
-- Name: FUNCTION resolve_listing(p_slug text); Type: ACL; Schema: horsegpt_read; Owner: -
--

REVOKE ALL ON FUNCTION horsegpt_read.resolve_listing(p_slug text) FROM PUBLIC;


--
-- Name: FUNCTION sync_member_results(p_rows jsonb); Type: ACL; Schema: horsegpt_read; Owner: -
--

REVOKE ALL ON FUNCTION horsegpt_read.sync_member_results(p_rows jsonb) FROM PUBLIC;


--
-- Name: FUNCTION w4_money(p text); Type: ACL; Schema: horsegpt_read; Owner: -
--

REVOKE ALL ON FUNCTION horsegpt_read.w4_money(p text) FROM PUBLIC;


--
-- Name: FUNCTION w4_q(p text, p_max integer); Type: ACL; Schema: horsegpt_read; Owner: -
--

REVOKE ALL ON FUNCTION horsegpt_read.w4_q(p text, p_max integer) FROM PUBLIC;


--
-- Name: FUNCTION w4_refresh(); Type: ACL; Schema: horsegpt_read; Owner: -
--

REVOKE ALL ON FUNCTION horsegpt_read.w4_refresh() FROM PUBLIC;


--
-- Name: FUNCTION w4_yr(p text); Type: ACL; Schema: horsegpt_read; Owner: -
--

REVOKE ALL ON FUNCTION horsegpt_read.w4_yr(p text) FROM PUBLIC;


--
-- PostgreSQL database dump complete
--


