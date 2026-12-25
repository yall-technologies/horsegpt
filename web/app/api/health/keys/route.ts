import { ANSWER_WAIT_MS } from "@core/net/answer-wait";
import { stripe } from "@features/plans-billing/server";
import { supabaseService } from "@core/supabase/service";
import { keysResponse } from "@/lib/health-keys";

// GET /api/health/keys: do the Stripe test key, the Supabase secret key and the Resend key work?
// Answers true/false only, never a key or a value. 404 in production. No sign-in needed elsewhere (proxy.ts).
export const dynamic = "force-dynamic";

export async function GET() {
  return keysResponse({ VERCEL_ENV: process.env.VERCEL_ENV }, {
    stripePrice: async () => {
      const id = process.env.STRIPE_PRICE_FREE_MONTHLY;
      if (!id) return null;
      return stripe<{ livemode?: boolean }>("GET", `/prices/${encodeURIComponent(id)}`);
    },
    plansCount: async () => {
      const sb = supabaseService();
      if (!sb) return null;
      const { count, error } = await sb.from("plans").select("*", { count: "exact", head: true });
      return error ? null : count ?? 0;
    },
    resendDomains: async () => {
      const key = process.env.RESEND_API_KEY;
      if (!key) return { status: 0 };
      const res = await fetch("https://api.resend.com/domains", { headers: { Authorization: `Bearer ${key}` }, cache: "no-store", signal: AbortSignal.timeout(ANSWER_WAIT_MS) });
      const j = (await res.json().catch(() => ({}))) as { name?: string };
      return { status: res.status, name: typeof j.name === "string" ? j.name : undefined };
    },
  });
}
