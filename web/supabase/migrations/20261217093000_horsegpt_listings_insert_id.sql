-- Posting an ad failed live ("permission denied for table listings", 2026-12-16 06:01Z): the app inserts the
-- listing id (made in the browser so photos can be stored under it first), but authenticated had no insert
-- right on that column. Applied live 2026-12-16 ~06:04Z. Undo: revoke insert (id) on horsegpt.listings from authenticated;
grant insert (id) on horsegpt.listings to authenticated;
