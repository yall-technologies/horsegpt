import "server-only";
import { createClient } from "@supabase/supabase-js";
import { supabaseConfig } from "@core/config/env";
import { tracedFetch } from "@core/observability/traced-fetch";

// Server-only Supabase client with the project's secret key, for the billing doors that are granted to
// service_role only (horsegpt.stripe_apply_event, svc_checkout_context, svc_customer_for, svc_link_customer,
// svc_checkout_session_created). Never import this from a client component. The key lives only in Vercel
// (SUPABASE_SECRET_KEY, sensitive). Returns null when it is not set, so routes answer 503 instead of crashing.
export function supabaseService() {
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!key) return null;
  const { url } = supabaseConfig();
  return createClient(url, key, {
    db: { schema: "horsegpt" },
    global: { fetch: tracedFetch },
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
