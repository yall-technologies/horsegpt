import "server-only";
import { NextResponse } from "next/server";
import { getMe } from "@core/supabase/server";
import { supabaseService } from "@core/supabase/service";
import { safeOrigin } from "../domain/billing-rules";
import { payments } from "./payments";

// POST -> { url } of the Stripe customer portal (TEST MODE): change card, receipts and invoices, switch
// plan (prorated), change seats, cancel at period end. Opened from Me > Manage card and receipts.
export async function portalRoute(req: Request) {
  const me = await getMe();
  if (!me) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const svc = supabaseService();
  if (!svc || !payments().ready()) return NextResponse.json({ error: "Billing isn't open yet." }, { status: 503 });
  const { data: customer, error } = await svc.rpc("svc_customer_for", { p_user: me.userId });
  if (error) return NextResponse.json({ error: "Could not load your billing. Try again." }, { status: 502 });
  if (!customer) return NextResponse.json({ error: "You don't have a paid plan yet." }, { status: 404 });
  try {
    const origin = safeOrigin(req.url, process.env.APP_ORIGIN);
    const portal = await payments().openAccountPage(customer as string, `${origin}/plans`);
    return NextResponse.json({ url: portal.url });
  } catch (e) {
    console.error("billing.portal", e instanceof Error ? e.message : e);
    return NextResponse.json({ error: "Could not open billing. Try again in a minute." }, { status: 502 });
  }
}
