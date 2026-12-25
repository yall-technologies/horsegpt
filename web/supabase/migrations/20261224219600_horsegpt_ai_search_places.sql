-- Web search can use any AI account in the pool, each at its own address, not only ollama.com. Our own machine answers the
-- same way (scripts/mac_ai). An account that only chats says so and is passed over; the app checks each address first.
-- One server-only function changes: it no longer leaves out accounts at other addresses. No saved row changes.
-- Order: the app code of this change goes live before anyone adds an account at another address.
-- Undo: supabase/undo/UNDO_20261224219600_horsegpt_ai_search_places.sql
create or replace function horsegpt.ai_search_accounts()
returns table (account_id uuid, account_label text, share_of_traffic int, api_key text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if to_regclass('vault.decrypted_secrets') is null then return; end if;
  return query execute
    'select a.id, a.label, a.share_of_traffic, s.decrypted_secret::text
       from horsegpt.ai_accounts a
       join vault.decrypted_secrets s on s.name = ''horsegpt_ai_account_'' || a.id::text
      where a.enabled and a.kind = ''ollama''
        and (a.cooldown_until is null or a.cooldown_until <= now())
      order by a.label';
end $$;
