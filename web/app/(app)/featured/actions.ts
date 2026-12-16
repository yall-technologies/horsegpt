"use server";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { checkoutForm, stripeTestKey } from "@/lib/featured";
import { setHorseSale, setSession, startPlacement } from "@/lib/data/featured";

export type FormResult = { ok: boolean; message: string } | null;
const str = (f: FormData, k: string, max = 300) => String(f.get(k) ?? "").trim().slice(0, max);
const uuid = (s: string) => (/^[0-9a-f-]{36}$/i.test(s) ? s : null);

async function origin() {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}

/** Pay to feature a listing for 7 or 30 days: Stripe Checkout in TEST mode only. */
export async function featureAction(_: FormResult, f: FormData): Promise<FormResult> {
  const key = stripeTestKey();
  if (!key) return { ok: false, message: "Payments aren't switched on yet. Nothing was charged." };
  const kind = str(f, "kind", 30);
  const item = uuid(str(f, "item"));
  const days = Number(str(f, "days", 2));
  if (!item || (days !== 7 && days !== 30)) return { ok: false, message: "Pick 7 or 30 days." };
  const p = await startPlacement(kind, item, days);
  if (!p.ok) return { ok: false, message: p.error };
  let url: string | null = null;
  try {
    const res = await fetch("https://api.stripe.com/v1/checkout/sessions", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/x-www-form-urlencoded" },
      body: checkoutForm({ placementId: p.id.id, title: p.id.title, days, amountCents: p.id.amount_cents, origin: await origin() }),
      signal: AbortSignal.timeout(15000),
    });
    const s = (await res.json()) as { id?: string; url?: string; livemode?: boolean };
    if (!res.ok || !s.id || !s.url || s.livemode) throw new Error(`stripe ${res.status}`);
    const saved = await setSession(p.id.id, s.id);
    if (!saved.ok) return { ok: false, message: saved.error };
    url = s.url;
  } catch (e) {
    console.error("[featured] checkout:", e instanceof Error ? e.message : e);
    return { ok: false, message: "The payment page didn't open. Nothing was charged: try again." };
  }
  redirect(url);
}

/** Put one of your horses up for sale or lease (or take it down). */
export async function horseSaleAction(_: FormResult, f: FormData): Promise<FormResult> {
  const id = uuid(str(f, "horse"));
  const st = str(f, "status", 14);
  if (!id) return { ok: false, message: "Pick a horse." };
  if (st !== "for_sale" && st !== "for_lease" && st !== "not_for_sale") return { ok: false, message: "Pick for sale, for lease or not for sale." };
  const r = await setHorseSale(id, st);
  if (!r.ok) return { ok: false, message: r.error };
  revalidatePath("/featured");
  return { ok: true, message: st === "not_for_sale" ? "Taken off the for-sale list." : "Listed. It shows in the for-sale list now." };
}
