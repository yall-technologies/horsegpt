-- HorseGPT directory: businesses from Kinnon's non-horse contact lists (yalls-backend). 2026-12-16.
--
-- PLAIN-ENGLISH SUMMARY
--   * Kinnon 2026-12-16 03:12 UTC: "yes to those if theyre businesses add them peopel may want to use them".
--   * Source: Master_Contacts_All.csv (his Drive, "Email Contacts - All Files"), the non-horse lists only.
--     Picked on the MacBook by ~/directory_load/extract.py (read-only):
--       - Construction list: rows that carry a business name (e.g. "Ratcliff Constructors LP"), 7,246 rows.
--       - Appliance store list: only the 19 rows that carry a business name; the other 29,370 are shoppers (people).
--       - Dallas COVID list: LEFT OUT ENTIRELY (24,831 rows). They are COVID-test patients; showing their email or
--         phone next to an employer name would expose health information.
--       - Rows with no business name at all (e.g. Registered_Contractors-2.xlsx, 4,343 rows with only an email,
--         phone and street) are left out for now. PARK: name them from their website domain later.
--     Merged by business name: 7,208 businesses (7,147 with a phone, 7,203 with an email, 863 with an address).
--   * This file only makes the holding table raw.contact_list_businesses. The CSV is loaded into it from the MacBook
--     with:  ~/roping_load/pg.sh -c "\copy raw.contact_list_businesses (source_id,name,category,phones,emails,address,state,sources) from '~/directory_load/nonequine_businesses.csv' csv header"
--   * The directory file (20261216_horsegpt_business_directory.sql) then adds them as "Non-equine service" listings,
--     skipping any whose name or phone is already in the horse business list, and hiding person-looking names.
--   * Nobody outside the database can read this table (row security on, no grants to signed-out visitors or members).
--
-- UNDO: drop table if exists raw.contact_list_businesses;

create table raw.contact_list_businesses (
  source_id text primary key check (source_id ~ '^mc-[0-9a-f]{16}$'),
  name text not null check (char_length(name) between 2 and 120),
  category text not null,
  phones text,
  emails text,
  address text,
  state text,
  sources text,
  loaded_at timestamptz not null default now()
);
alter table raw.contact_list_businesses enable row level security;
revoke all on raw.contact_list_businesses from anon, authenticated;
