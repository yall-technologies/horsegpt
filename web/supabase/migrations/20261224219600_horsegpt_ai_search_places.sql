-- Web search can use any AI account in the pool, each at its own address, not only ollama.com. Our own machine answers the
-- same way (scripts/mac_ai). An account that only chats says so and is passed over; the app checks each address first.
-- Additive: one new server-only function. ai_search_accounts stays as it is for the code that is live now.
-- Undo: supabase/undo/UNDO_20261224219600_horsegpt_ai_search_places.sql
create function horsegpt.ai_search_places()
returns table (account_id uuid, account_label text, base_url text, share_of_traffic int, api_key text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if to_regclass('vault.decrypted_secrets') is null then return; end if;
  return query execute
    'select a.id, a.label, a.base_url, a.share_of_traffic, s.decrypted_secret::text
       from horsegpt.ai_accounts a
       join vault.decrypted_secrets s on s.name = ''horsegpt_ai_account_'' || a.id::text
      where a.enabled and a.kind = ''ollama'' and (a.cooldown_until is null or a.cooldown_until <= now())
      order by a.label';
end $$;
revoke all on function horsegpt.ai_search_places() from public, anon, authenticated;
grant execute on function horsegpt.ai_search_places() to service_role;
