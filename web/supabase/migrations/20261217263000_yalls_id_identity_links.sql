-- yalls_id.identity_links: shared-login (Yalls ID) link table, checklist row 148.
-- Kinnon 02:28Z/02:33Z Dec 16: Yalls ID = HorseGPT APP auth uuid for now; named yalls_id, not horsegpt;
-- must be movable to its own Yalls ID project with the SAME uuids; nothing may depend on login staying inside HorseGPT.
-- So: NO foreign key to auth.users or horsegpt.accounts (table can be copied out as-is), one row per (app, app login).
-- UNDO: drop trigger if exists accounts_yalls_id_link on horsegpt.accounts; drop function if exists yalls_id.link_horsegpt_account(); drop table if exists yalls_id.identity_links;
begin;
create table if not exists yalls_id.identity_links (
  yalls_id     uuid not null,
  app          text not null check (app ~ '^[a-z][a-z0-9_]{1,40}$'),
  app_user_id  uuid not null,
  linked_at    timestamptz not null default now(),
  unlinked_at  timestamptz,
  primary key (app, app_user_id)
);
create index if not exists identity_links_yalls_id_idx on yalls_id.identity_links (yalls_id);
comment on table yalls_id.identity_links is 'Yalls ID shared login: one row per app login. yalls_id = the shared person id (today = HorseGPT APP auth.users.id, same uuid when moved to its own project). No FKs on purpose so it can move.';
alter table yalls_id.identity_links enable row level security;
alter table yalls_id.identity_links force row level security;
revoke all on yalls_id.identity_links from public, anon, authenticated;

-- every HorseGPT account gets its link (same uuid)
insert into yalls_id.identity_links (yalls_id, app, app_user_id, linked_at)
select a.user_id, 'horsegpt', a.user_id, coalesce(a.created_at, now()) from horsegpt.accounts a
on conflict do nothing;

create or replace function yalls_id.link_horsegpt_account() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into yalls_id.identity_links (yalls_id, app, app_user_id) values (new.user_id, 'horsegpt', new.user_id)
  on conflict do nothing;
  return new;
end $$;
revoke all on function yalls_id.link_horsegpt_account() from public, anon, authenticated;
drop trigger if exists accounts_yalls_id_link on horsegpt.accounts;
create trigger accounts_yalls_id_link after insert on horsegpt.accounts
  for each row execute function yalls_id.link_horsegpt_account();
commit;
