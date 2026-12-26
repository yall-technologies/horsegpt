-- Undoes 20261224219600: web search uses ollama.com accounts only again.
create or replace function horsegpt.ai_search_accounts()
returns table (account_id uuid, account_label text, share_of_traffic int, api_key text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if to_regclass('vault.decrypted_secrets') is null then return; end if;
  return query execute
    'select a.id, a.label, a.share_of_traffic, s.decrypted_secret::text
       from horsegpt.ai_accounts a
       join vault.decrypted_secrets s on s.name = ''horsegpt_ai_account_'' || a.id::text
      where a.enabled and a.kind = ''ollama'' and a.base_url ~ ''^https://(www\.)?ollama\.com(/|$)''
        and (a.cooldown_until is null or a.cooldown_until <= now())
      order by a.label';
end $$;
