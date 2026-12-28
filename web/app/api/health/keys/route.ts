import { stripe } from "@features/plans-billing/server";
import { PROD_HOSTS } from "@core/hosts";
import { supabaseService } from "@core/supabase/service";
import { checkPlatformKeys, webSearch } from "@core/ai";
import { runCodes, runPaper } from "@features/uploads-documents/real-ai-test/run";
import { keysResponse, type WebhookRow } from "@/lib/health-keys";

// GET /api/health/keys: do the Stripe test key, the Supabase secret key, the Resend key and the AI keys work,
// and does Stripe send plan payments to the live site? Answers in true/false and short words, never a key or a value. 404 in production. No sign-in needed elsewhere (proxy.ts).
export const dynamic = "force-dynamic";
export const maxDuration = 300;

const WEBHOOK_PAGE = 100;

export async function GET(req: Request) {
  // Test branch only, never merged: reads one made-up Coggins paper with the real AI. Saves nothing.
  const paper = new URL(req.url).searchParams.get("paper");
  if (paper !== null) return process.env.VERCEL_ENV === "production" ? new Response(null, { status: 404 }) : Response.json(paper === "codes" ? await runCodes() : await runPaper(Number(paper)));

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
      const res = await fetch("https://api.resend.com/domains", { headers: { Authorization: `Bearer ${key}` }, cache: "no-store" });
      const j = (await res.json().catch(() => ({}))) as { name?: string };
      return { status: res.status, name: typeof j.name === "string" ? j.name : undefined };
    },
    stripeWebhooks: async () => (await stripe<{ data?: WebhookRow[] }>("GET", "/webhook_endpoints", { limit: WEBHOOK_PAGE })).data ?? null,
    liveHosts: PROD_HOSTS,
    aiKeys: () => checkPlatformKeys(),
    webSearch: async () => (await webSearch("barrel racing")).providers,
  });
}
