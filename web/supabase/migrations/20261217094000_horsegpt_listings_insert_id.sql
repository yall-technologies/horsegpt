-- Applied LIVE ~06:04Z Dec 16 as a direct grant (not recorded in migration history). Renamed from 20261217093000, which phone_first_v2 already uses.
-- Posting an ad failed live ("permission denied for table listings", 2026-12-16 06:01Z): the app inserts the
-- listing id (made in the browser so photos can be stored under it first), but authenticated had no insert
-- right on that column. Applied live 2026-12-16 ~06:04Z. Undo: revoke insert (id) on horsegpt.listings from authenticated;
grant insert (id) on horsegpt.listings to authenticated;
