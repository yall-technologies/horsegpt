-- Tools: what a member puts on a horse's stall card, saved to their account (it was kept only on one phone). Holds which contacts and vet to
-- show, never their numbers: those stay in the lockbox and the vet list. Additive.
-- Undo: supabase/undo/UNDO_20261226050100_horsegpt_stall_cards.sql
create table horsegpt.stall_cards (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  animal_id uuid not null references horsegpt.animals (id) on delete cascade,
  contact_ids uuid[] not null default '{}' check (cardinality(contact_ids) <= 20),
  provider_id uuid references horsegpt.providers (id) on delete set null,
  notes text check (notes is null or char_length(notes) <= 300),
  show_feeding boolean not null default true,
  show_medications boolean not null default true,
  qr text not null default 'text' check (qr in ('text', 'page', 'none')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, animal_id)
);
comment on table horsegpt.stall_cards is 'A member''s own choices for one horse''s printed stall card: contacts, vet, notes and what the QR code holds.';
create index stall_cards_animal_idx on horsegpt.stall_cards (animal_id);
create index stall_cards_provider_idx on horsegpt.stall_cards (provider_id);
alter table horsegpt.stall_cards enable row level security;
alter table horsegpt.stall_cards force row level security;
create policy stall_cards_select on horsegpt.stall_cards for select to authenticated using (user_id = (select auth.uid()));
create policy stall_cards_insert on horsegpt.stall_cards for insert to authenticated
  with check (user_id = (select auth.uid()) and horsegpt.is_member() and horsegpt.can_see_horse(animal_id));
create policy stall_cards_update on horsegpt.stall_cards for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()) and horsegpt.can_see_horse(animal_id));
create policy stall_cards_delete on horsegpt.stall_cards for delete to authenticated using (user_id = (select auth.uid()));
revoke all on horsegpt.stall_cards from public, anon, authenticated;
grant select, insert, update, delete on horsegpt.stall_cards to authenticated;
grant all on horsegpt.stall_cards to service_role;
create trigger stall_cards_touch before update on horsegpt.stall_cards for each row execute function horsegpt.touch_updated_at();
insert into core.node_sources
  (home_table, id_column, key_columns, entity_type, kind, kind_column, label_column, owner_column, owner_relation, private_links, on_demand, description)
values ('stall_cards', 'id', '{id}', 'document_artifact', 'stall_card', null, null, 'user_id', 'belongs_to', true, true, 'A member''s stall card choices for one horse, made a node when first looked up')
on conflict (home_table) do nothing;
create trigger stall_cards_node after delete on horsegpt.stall_cards for each row execute function core.sync_node_trigger();
