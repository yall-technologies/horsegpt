import "server-only";
import Link from "next/link";
import { loadRows } from "@core/data/safe";
import { Card } from "@core/ui/card";
import { supabaseServer } from "@core/supabase/server";
import { ActionForm } from "@/components/breeding/action-form";
import { Section } from "@/components/breeding/bits";
import { Field, Select } from "@/components/care/fields";
import { me } from "@/lib/data/breeding-shared";
import type { Breeding } from "@/lib/data/breeding-types";
import { rebreed } from "../actions/rebreed";
import { withdrawBooking } from "../actions/withdraw-booking";
import { BOOKING_WORDS, CONTRACT_WORDS, CUTOFF_HOUR_START, isLiveContract } from "../domain/contract-words";
import { shippingWords } from "../domain/stallion-words";
import { appSettings } from "@/lib/breeding/settings";
import { loadContracts } from "../services/load-contracts";
import { noteOk } from "../services/note-ok";
import { AskForSemen, type SemenKind } from "./order-ask-form";
import { yearOf } from "../domain/year-of";

type Ships = { methods: string[] | null; shipping_note: string | null; collection_days: string[] | null; order_cutoff_hour: number | null };
const SHIPPED_KINDS: SemenKind[] = ["fresh_cooled", "frozen"];
const linkClass = "inline-flex min-h-12 items-center font-semibold";

/** Where a booking stands, what can be done next, and the rebreed when she came up open or lost. */
export async function BookingStatus({ b, today, side, parent = false }: { b: Breeding; today: string; side: "mare" | "stallion" | null; parent?: boolean }) {
  const again = (b.status === "open" || b.status === "lost") && Boolean(b.stallion_animal_id) && (b.booking_state === "accepted" || side === "stallion");
  if (!b.asked_at && !again) return null;
  return (
    <>
      {b.asked_at && <Booking b={b} today={today} parent={parent} />}
      {again && <RebreedForm b={b} today={today} side={side} />}
    </>
  );
}

async function Booking({ b, today, parent }: { b: Breeding; today: string; parent: boolean }) {
  const ordering = b.booking_state === "accepted" && b.method !== "live_cover" && Boolean(b.stallion_animal_id) && ["booked", "bred", "open"].includes(b.status);
  const [{ userId }, note, contracts, settings, ships] = await Promise.all([
    me(), noteOk(b.id), loadContracts(b.id), appSettings(),
    ordering ? supabaseServer().then((sb) => loadRows<Ships>(sb.from("stallion_details").select("methods,shipping_note,collection_days,order_cutoff_hour").eq("animal_id", b.stallion_animal_id!).limit(1))) : null,
  ]);
  const contract = contracts.rows.find(isLiveContract) ?? contracts.rows[0];
  const d = ships?.rows[0];
  const kinds = SHIPPED_KINDS.filter((k) => !d?.methods?.length || d.methods.includes(k));
  // The person who asked, or their linked parent (on the mare's side without the mare).
  const asker = userId === b.created_by || parent;
  const open = b.booking_state === "waiting" || b.booking_state === "waitlisted" || (b.booking_state === "accepted" && b.status === "booked");
  const canWithdraw = asker && open;
  return (
    <Section id="booking-h" title="Booking">
      <Card className="grid grid-cols-[minmax(0,1fr)] gap-3">
        <p className="text-[19px] font-bold">{b.booking_state ? BOOKING_WORDS[b.booking_state] : "Asked for"}</p>
        {b.booking_answer && <p className="long-text">The stallion&apos;s side wrote: {b.booking_answer}</p>}
        <p className="flex flex-wrap gap-x-5">
          <Link href={`/breeding/${b.id}/contract`} className={linkClass}>Contract: {contracts.state === "error" ? "didn't load" : contract ? CONTRACT_WORDS[contract.state] : "none yet"}</Link>
          <Link href="/breeding/orders" className={linkClass}>Semen orders</Link>
          <Link href={`/breeding/${b.id}/papers`} className={linkClass}>Foal papers</Link>
        </p>
        {canWithdraw && <ActionForm action={withdrawBooking} submit="Take back this booking" icon="close" variant="secondary" hidden={{ booking: b.id }} />}
      </Card>
      {ordering && (ships?.state === "error" ? <p role="alert">His shipping details didn&apos;t load. Reload to order semen.</p>
        : kinds.length ? <AskForSemen booking={b.id} kinds={kinds} preferred={b.method} today={today} note={d?.shipping_note ?? null}
            noteOk={note} shipping={shippingWords(d?.collection_days ?? [], d?.order_cutoff_hour ?? settings.number("semen_cutoff_hour", CUTOFF_HOUR_START))} />
        : <p className="text-muted">He isn&apos;t listed for shipped or frozen semen. Ask the stallion&apos;s side.</p>)}
    </Section>
  );
}

const SEASONS_ON_FROM_FIRST = 2;
function RebreedForm({ b, today, side }: { b: Breeding; today: string; side: "mare" | "stallion" | null }) {
  const first = Math.max(b.season_year, yearOf(today));
  const years = [first, first + 1].filter((y) => y <= b.season_year + SEASONS_ON_FROM_FIRST);
  if (!years.length) return null;
  return (
    <Section id="again-h" title="Breed her again" sub="Same mare, same stallion, no new stud fee.">
      <Card className="grid gap-3">
        {side !== "stallion" && <p>With a live foal guarantee, her breeding date saved and the fee marked paid, she is booked at once if a place is left. Otherwise the stallion&apos;s side answers first.</p>}
        <ActionForm action={rebreed} submit="Breed her again" hidden={{ booking: b.id }}>
          <Field label="Season" htmlFor="again-year"><Select id="again-year" name="year" defaultValue={String(years[0])}>{years.map((y) => <option key={y} value={y}>{y}</option>)}</Select></Field>
        </ActionForm>
      </Card>
    </Section>
  );
}
