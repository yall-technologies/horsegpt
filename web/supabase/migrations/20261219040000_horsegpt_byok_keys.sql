-- BYOK: a member's own AI key (Phase 2, Dec 19). NOT APPLIED: waits for Kinnon's go by name, shown with its undo first.
-- App byok-keys owns horsegpt.ai_own_keys and the byok_* functions.
--  1. One row per member: vendor kind, address, model, capability flags, the key SEALED (AES-256-GCM, done by the
--     server with BYOK_SEAL_KEY before it reaches the database; the database never sees the plain key) and its last 4.
--  2. Write-only: members can read only has_key/last4/kind/address/model (column grants); the sealed key column is
--     readable by service_role alone. Saves and deletes go through byok_save / byok_delete (own row only).
--  3. ai_usage.billing_source ('platform' | 'byok'): who pays for each AI call. Old rows are 'platform'.
-- Security laws in code, not here: https-only + SSRF block (core/net), capability flags checked with Zod.
-- Undo: supabase/undo/UNDO_20261219040000_horsegpt_byok_keys.sql
begin;

create table horsegpt.ai_own_keys (
  user_id uuid primary key references auth.users (id) on delete cascade,
  kind text not null check (kind in ('openai-compat', 'anthropic', 'gemini', 'byok-custom')),
  base_url text check (base_url is null or (base_url like 'https://%' and char_length(base_url) <= 300)),
  model text not null check (char_length(model) between 1 and 120),
  caps jsonb not null check (jsonb_typeof(caps) = 'object'),
  sealed_key text not null check (char_length(sealed_key) between 20 and 4000),
  last4 text not null check (char_length(last4) = 4),
  updated_at timestamptz not null default now()
);
comment on table horsegpt.ai_own_keys is
  'A member''s own AI key (BYOK). sealed_key is encrypted by the app server; members never read it back.';
alter table horsegpt.ai_own_keys enable row level security;
alter table horsegpt.ai_own_keys force row level security;
revoke all on horsegpt.ai_own_keys from anon, authenticated;
grant select (user_id, kind, base_url, model, caps, last4, updated_at) on horsegpt.ai_own_keys to authenticated;
grant select, insert, update, delete on horsegpt.ai_own_keys to service_role;
create policy ai_own_keys_own_read on horsegpt.ai_own_keys for select to authenticated
  using (user_id = (select auth.uid()));

create or replace function horsegpt.byok_save(p_kind text, p_base_url text, p_model text, p_caps jsonb,
  p_sealed_key text, p_last4 text)
returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  insert into horsegpt.ai_own_keys (user_id, kind, base_url, model, caps, sealed_key, last4)
  values (me, p_kind, nullif(p_base_url, ''), p_model, p_caps, p_sealed_key, p_last4)
  on conflict (user_id) do update set kind = excluded.kind, base_url = excluded.base_url, model = excluded.model,
    caps = excluded.caps, sealed_key = excluded.sealed_key, last4 = excluded.last4, updated_at = now();
end $$;

create or replace function horsegpt.byok_delete()
returns void language sql security definer set search_path = '' as $$
  delete from horsegpt.ai_own_keys where user_id = auth.uid();
$$;

revoke all on function horsegpt.byok_save(text, text, text, jsonb, text, text) from public, anon;
revoke all on function horsegpt.byok_delete() from public, anon;
grant execute on function horsegpt.byok_save(text, text, text, jsonb, text, text) to authenticated;
grant execute on function horsegpt.byok_delete() to authenticated;

alter table horsegpt.ai_usage add column billing_source text not null default 'platform'
  check (billing_source in ('platform', 'byok'));

commit;
