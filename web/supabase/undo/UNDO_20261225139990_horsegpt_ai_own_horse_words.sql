-- Undoes 20261225139990: takes the added words off the two rows again. The web version can stay: without them it picks as before.
update horsegpt.ai_tool_registry r set words = array(select w from unnest(r.words) with ordinality x(w, n) where w <> all (a.words) order by n)
  from (values
    ('check_horse_status', '{my horse}'::text[]),
    ('log_care_or_feed', '{my horse,shot,vaccin,worm,teeth,dentist,dental,hoof,shoeing,medicine,medicat,inyecci,diente,medicina}'::text[])
  ) a(tool_key, words) where r.tool_key = a.tool_key;
