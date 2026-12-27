import "server-only";
import { CHECKOUT_API, testKey } from "../data/event-pay";
import { PAY_KIND } from "../domain/event-payment";

const NAME_MAX = 120;

export async function startCheckout(p: { eventId: string; eventName: string; payer: string; cents: number; fee: number; back: string }): Promise<string | null> {
  const key = testKey();
  if (!key) return null;
  const body = new URLSearchParams({
    mode: "payment", "line_items[0][quantity]": "1", "line_items[0][price_data][currency]": "usd", "line_items[0][price_data][unit_amount]": String(p.cents),
    "line_items[0][price_data][product_data][name]": `Entries: ${p.eventName}`.slice(0, NAME_MAX), "metadata[kind]": PAY_KIND, "metadata[event_id]": p.eventId, "metadata[payer_id]": p.payer, "metadata[fee_cents]": String(p.fee),
    client_reference_id: p.payer, success_url: `${p.back}?paid={CHECKOUT_SESSION_ID}#owe`, cancel_url: `${p.back}#owe`,
  });
  if (p.fee > 0) {
    // Its own line on the card page, so nobody is surprised.
    for (const [k, v] of [["quantity", "1"], ["price_data][currency", "usd"], ["price_data][unit_amount", String(p.fee)], ["price_data][product_data][name", "Card fee"]]) body.set(`line_items[1][${k}]`, v ?? "");
  }
  try {
    const res = await fetch(CHECKOUT_API, { method: "POST", headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/x-www-form-urlencoded" }, body, cache: "no-store" });
    return res.ok ? ((await res.json()) as { url?: string }).url ?? null : null;
  } catch { return null; }
}
