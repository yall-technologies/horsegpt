-- Junk-name rules for horsegpt_read.ent_horse / ent_person (scraped table rows, placeholders, reg numbers, URLs).
-- Used by 20261216j_entity_junk_archive.sql. Returns the rule name, or null when the name looks real.
create or replace function horsegpt_read.ent_junk_horse_rule(p_name text) returns text
language sql immutable set search_path to '' as $f$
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
$f$;

create or replace function horsegpt_read.ent_junk_person_rule(p_name text) returns text
language sql immutable set search_path to '' as $f$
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
    when length(regexp_replace(p_name, '[^A-Za-z]', '', 'g')) < 3 then 'too short'
    when p_name ~ '\S\s{3,}\S' and p_name ~ '\d' then 'spilled table row'
    when length(p_name) > 120 then 'too long'
  end
$f$;
