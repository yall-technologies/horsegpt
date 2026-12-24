import "server-only";
import { NextResponse } from "next/server";
import { supabaseService } from "@core/supabase/service";
import { dbErrorToResponse } from "../domain/billing-rules";
import { parsePlanAction } from "../domain/parse-plan-action";
import { planStripeParams } from "../domain/plan-stripe-params";
import { askPlanDoor } from "./ask-plan-door";
import { saveSubscriptionState } from "./save-subscription-state";
import { stripe } from "./stripe-request";
import { stripeReady } from "./stripe-ready";

const MS = 1000;

// POST { action: "cancel" | "keep" | "break" | "end_break", reason?, comment?, months? } (TEST MODE).
// The caller (app/api/billing/plan-change) has already checked the sign-in. The database says whether the member may; Stripe makes the change; Stripe's answer is what gets saved.
export async function planChangeRoute(req: Request) {
  const action = parsePlanAction(await req.json().catch(() => null));
  if (!action) return NextResponse.json({ error: "Pick what to do with your plan." }, { status: 400 });
  const svc = supabaseService();
  if (!svc || !stripeReady()) return NextResponse.json({ error: "Billing isn't open yet." }, { status: 503 });
  const door = await askPlanDoor(action);
  if (door.error) {
    const r = dbErrorToResponse(door.error);
    return NextResponse.json({ error: r.status === 502 ? "Your plan could not be changed. Try again in a minute." : r.error }, { status: r.status });
  }
  if (!door.row) return NextResponse.json({ error: "You don't have a paid plan to change." }, { status: 404 });
  try {
    const sub = await stripe("POST", `/subscriptions/${door.row.stripe_subscription_id}`, planStripeParams(action, door.row.resumes_at ?? null));
    const failed = await saveSubscriptionState(svc, sub, Math.floor(Date.now() / MS));
    // Stripe made the change and its webhook saves it too, so this is not an error for the member.
    if (failed) console.error("billing.plan-change save", failed);
    return NextResponse.json({ ok: true });
  } catch (e) {
    console.error("billing.plan-change", action.action, e instanceof Error ? e.message : e);
    return NextResponse.json({ error: "Your plan was not changed. Try again in a minute." }, { status: 502 });
  }
}
