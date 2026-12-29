-- GitHub click-through checks ONLY: one test-only fake AI account (Kinnon, Dec 19: yes). Never run on a real database.
-- Points every preset at the fake AI that scripts/mock-services.mjs serves over https in CI. The app accepts that
-- local address only inside a GitHub Actions run with MOCK_AI_BASE_URL set to the same address
-- (src/core/net/dev-mock-endpoint.ts). Web search gets no account (the address is not ollama.com), so tests never
-- reach the real web. Run: psql "$DB_URL" -v ON_ERROR_STOP=1 -f scripts/ci-seed-ai-pool.sql
do $$
declare
  v_account uuid;
  v_model uuid;
  v_preset text;
begin
  update horsegpt.system_settings set value = '"127.0.0.1"'::jsonb where key = 'ai_own_hosts';
  update horsegpt.system_settings set value = '"mock"'::jsonb where key = 'ai_own_models';
  insert into horsegpt.ai_accounts (label, kind, base_url, share_of_traffic, has_key, runs_on)
  values ('Test AI (CI only)', 'ollama', 'https://127.0.0.1:4443/v1', 100, true, 'own')
  returning id into v_account;
  perform vault.create_secret('ci-test-key', 'horsegpt_ai_account_' || v_account::text);
  insert into horsegpt.ai_models (account_id, model_id, source, reads_images)
  values (v_account, 'mock', 'typed', true)
  returning id into v_model;
  foreach v_preset in array array['fast', 'tools', 'deep', 'vision'] loop
    insert into horsegpt.ai_preset_models (preset_slug, model_id, priority) values (v_preset, v_model, 1);
  end loop;
end $$;
