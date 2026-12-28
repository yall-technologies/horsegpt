"use server";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "@core/data/db";
import { liveNumbers } from "@core/policy/live";
import { readLiveFlag } from "@core/policy/live-flag";
import { readRows } from "../data/call";
import { cardFee, payChoices, type Owes } from "../domain/event-payment";
import { startCheckout } from "../services/start-checkout";
import { id, say, slug, text, type FormResult } from "../domain/form";

/** The page sends only how many parts; what that costs is worked out here from what is really owed. */
export async function payEventAction(_: FormResult, f: FormData): Promise<FormResult> {
  const event = id(f, "event"), s = slug(f), { sb, userId } = await db();
  if (!event || !s || !userId) return say(false, "That event wasn't found.");
  if (!(await readLiveFlag("event_card_pay"))) return say(false, "Card payments aren't on. Pay the show office.");
  const [owed, n, ev] = await Promise.all([readRows<Owes>("my_event_owed", { p_event: event }), liveNumbers(["event_pay_parts_max", "event_card_fee_percent", "event_card_fee_cents"]), sb.from("events").select("name").eq("id", event).maybeSingle()]);
  const o = owed.rows[0];
  const pick = o && payChoices({ total_cents: Number(o.total_cents), paid_cents: Number(o.paid_cents), payments: o.payments }, n.event_pay_parts_max).find((c) => String(c.parts) === text(f, "parts"));
  if (!pick || !ev.data) return say(false, "There's nothing to pay here right now.");
  const h = await headers();
  const url = await startCheckout({ eventId: event, eventName: (ev.data as { name: string }).name, payer: userId, cents: pick.cents, fee: cardFee(pick.cents, { percent: n.event_card_fee_percent, cents: n.event_card_fee_cents }), back: `${h.get("x-forwarded-proto") ?? "https"}://${h.get("host")}/events/${s}` });
  if (!url) return say(false, "The card page didn't open. Try again in a minute, or pay the show office.");
  redirect(url);
}
