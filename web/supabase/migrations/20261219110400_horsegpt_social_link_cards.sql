-- Corral W14 (Phase 3 Track A), SO-14 / S8: link preview cards.
--   link_cards holds one row per web address (by its sha-256), filled only by the server's link reader (service key)
--   after an https-only, private-address-blocked fetch. Members read cards; nobody else writes them.
--   Settings: how old a card can get before it is read again, how long the reader waits, and how many links in one
--   post get a card. The reader itself is switched by social_link_reader (20261219110030).
-- Additive only. Undo: supabase/undo/UNDO_20261219110400_*.sql.

insert into horsegpt.system_settings (key, value, is_public, owner_only, description, value_kind, min_value, max_value, label, category, unit) values
  ('social_link_card_days', '7'::jsonb, false, false, 'Days before a link preview is read again.', 'integer', 1, 90, 'Link preview refresh', 'Social', 'days'),
  ('social_link_wait_seconds', '4'::jsonb, false, false, 'Longest wait for a linked site before the post shows a plain link.', 'integer', 1, 15, 'Link reader wait', 'Social', 'seconds'),
  ('social_link_cards_per_post', '3'::jsonb, false, false, 'Links in one post that get a preview card.', 'integer', 0, 10, 'Link cards per post', 'Social', 'links')
on conflict (key) do nothing;

create table horsegpt.link_cards (
  url_hash text primary key check (url_hash ~ '^[0-9a-f]{64}$'),
  url text not null check (char_length(url) between 9 and 2048 and url like 'https://%'),
  title text check (char_length(title) <= 300),
  description text check (char_length(description) <= 600),
  image_url text check (image_url is null or (char_length(image_url) <= 2048 and image_url like 'https://%')),
  site text check (char_length(site) <= 120),
  ok boolean not null default true,
  fetched_at timestamptz not null default now()
);
alter table horsegpt.link_cards owner to postgres;
alter table horsegpt.link_cards enable row level security;
alter table horsegpt.link_cards force row level security;
revoke all on horsegpt.link_cards from public, anon, authenticated;
grant select on horsegpt.link_cards to authenticated;
grant all on horsegpt.link_cards to service_role;
create policy link_cards_read on horsegpt.link_cards for select to authenticated using (horsegpt.is_member());
