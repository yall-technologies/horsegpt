-- "Horse 1" pages that one site gave a sire still acted as a horse: the old rule kept any page with a sire. Such a page is
-- many people's runs under one typed name, so it is hidden when the barrel results fed it, or when the name says "horse" itself.
-- A page that is a parent of other horses stays, for a person to look at. No row is deleted: is_on = false on a name brings its pages back.
do $do$
declare d text := pg_get_functiondef('horsegpt_read.names_placeholders()'::regprocedure);
  a text := E'where e.name_norm = q.nn and e.sire_name is null\n      and e.offspring = 0 and not (e.sources ?| array[''equine'', ''allbreed'', ''roping'']))';
  b text := E'where e.name_norm = q.nn and e.offspring = 0\n      and (e.sources ? ''barrel'' or q.nn ~ ''\\mhorse\\M'' or (e.sire_name is null and not (e.sources ?| array[''equine'', ''allbreed'', ''roping'']))))';
begin
  if position(b in d) = 0 then
    if length(d) - length(replace(d, a, '')) <> length(a) then raise exception 'names_placeholders() changed; edit the rule by hand'; end if;
    execute replace(d, a, b);
  end if;
  perform horsegpt_read.names_placeholders();
end $do$;
