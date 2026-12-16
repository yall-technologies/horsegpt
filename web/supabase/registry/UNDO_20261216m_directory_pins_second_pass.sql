-- Undo the 2026-12-16 second-pass map pins (every row it set carries geo_source ending in _20261216m).
update horsegpt_read.businesses set lat = null, lng = null, geo_precision = null, geo_source = null where geo_source like '%\_20261216m';
-- Backup of the rows as they were: horsegpt_read.businesses_bak_20261216m
