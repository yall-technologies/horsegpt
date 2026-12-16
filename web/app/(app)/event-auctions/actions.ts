"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { checkBid, lotProblems, parseDollars, type LotRules } from "@/lib/auction";
import { isYmd, zonedToUtc } from "@/lib/care-dates";
import { getTz } from "@/lib/tz";
import { db } from "@/lib/data/db";
import { uploadMedia } from "@/lib/data/events-extra";
import { cancelLot, createLot, getLot, placeBid, updateLotText, type Lot } from "@/lib/data/event-auctions";

export type ActResult = { ok: boolean; message: string } | null;
const str = (f: FormData, k: string, max = 300) => String(f.get(k) ?? "").trim().slice(0, max);
const uuid = (s: string) => (/^[0-9a-f-]{36}$/i.test(s) ? s : null);

const rulesOf = (l: Lot): LotRules => ({
  status: l.status, sellerId: l.seller_id, startsAt: l.starts_at, endsAt: l.ends_at, originalEndsAt: l.original_ends_at, startingCents: l.starting_cents,
  incrementCents: l.increment_cents, reserveCents: l.reserve_cents, highBidCents: l.high_bid_cents, highBidderId: l.high_bidder_id, bidCount: l.bid_count,
  softCloseMinutes: l.soft_close_minutes, extendMinutes: l.extend_minutes,
});

export type BidResult = { ok: true; message: string; highBidCents: number; endsAt: string; bidCount: number } | { ok: false; message: string };

/** Places a bid. Checked here for a quick answer, and again (for real) in the database. */
export async function bidAction(lotId: string, cents: number): Promise<BidResult> {
  const id = uuid(lotId);
  if (!id) return { ok: false, message: "That lot isn't here." };
  const { lot, me } = await getLot(id);
  if (!lot || !me) return { ok: false, message: "That lot isn't here." };
  const pre = checkBid(rulesOf(lot), me, Math.round(cents), new Date());
  if (!pre.ok) return { ok: false, message: pre.message };
  const r = await placeBid(id, Math.round(cents));
  if (!r.ok) return { ok: false, message: r.error };
  revalidatePath(`/event-auctions/${id}`);
  revalidatePath("/event-auctions");
  return { ok: true, message: r.extended ? "You're the high bidder. A late bid adds time, so bidding now ends a little later." : "You're the high bidder.",
    highBidCents: r.highBidCents, endsAt: r.endsAt, bidCount: r.bidCount };
}

export async function createLotAction(_: ActResult, f: FormData): Promise<ActResult> {
  const tz = await getTz();
  const startDay = str(f, "startDay", 10), startTime = str(f, "startTime", 5) || "08:00";
  const endDay = str(f, "endDay", 10), endTime = str(f, "endTime", 5) || "20:00";
  if (!isYmd(endDay)) return { ok: false, message: "Pick the day bidding ends." };
  const startsAt = isYmd(startDay) ? zonedToUtc(startDay, startTime, tz) : new Date().toISOString();
  const endsAt = zonedToUtc(endDay, endTime, tz);
  const startingCents = parseDollars(str(f, "starting", 14));
  const incrementCents = parseDollars(str(f, "step", 14));
  const reserveIn = str(f, "reserve", 14);
  const reserveCents = reserveIn ? parseDollars(reserveIn) : null;
  if (reserveIn && reserveCents == null) return { ok: false, message: "Type the reserve in dollars, or leave it empty." };
  const title = str(f, "title", 120);
  const problems = lotProblems({ title, startingCents, incrementCents, reserveCents, startsAt, endsAt }, new Date(Date.now() - 60_000));
  if (problems.length) return { ok: false, message: problems.join(" ") };
  const { userId } = await db();
  const photos = f.getAll("photos").filter((x): x is File => x instanceof File && x.size > 0).slice(0, 8);
  const paths: string[] = [];
  for (const p of photos) {
    if (!["image/jpeg", "image/png", "image/webp"].includes(p.type)) return { ok: false, message: "Photos must be JPG, PNG or WebP." };
    if (p.size > 10 * 1024 * 1024) return { ok: false, message: "Each photo must be under 10 MB." };
    const up = await uploadMedia(userId!, "lots", p);
    if (!up.ok) return { ok: false, message: up.error };
    paths.push(up.id);
  }
  const kind = str(f, "kind") === "item" ? "item" : "horse";
  const soft = Number(str(f, "soft", 2));
  const r = await createLot({
    kind, title, description: str(f, "description", 4000) || null, location: str(f, "location", 120) || null, startingCents: startingCents!, incrementCents: incrementCents!,
    reserveCents, startsAt, endsAt, softCloseMinutes: [0, 2, 5, 10].includes(soft) ? soft : 2, photoPaths: paths, animalId: kind === "horse" ? uuid(str(f, "horse")) : null,
  });
  if (!r.ok) return { ok: false, message: r.error };
  revalidatePath("/event-auctions");
  redirect(`/event-auctions/${r.id}?listed=1`);
}

export async function editLotAction(_: ActResult, f: FormData): Promise<ActResult> {
  const id = uuid(str(f, "lot"));
  if (!id) return { ok: false, message: "That lot isn't here." };
  const r = await updateLotText(id, str(f, "description", 4000) || null, str(f, "location", 120) || null);
  if (!r.ok) return { ok: false, message: r.error };
  revalidatePath(`/event-auctions/${id}`);
  return { ok: true, message: "Lot details saved." };
}

export async function cancelLotAction(_: ActResult, f: FormData): Promise<ActResult> {
  const id = uuid(str(f, "lot"));
  if (!id) return { ok: false, message: "That lot isn't here." };
  const r = await cancelLot(id);
  if (!r.ok) return { ok: false, message: r.error };
  revalidatePath(`/event-auctions/${id}`);
  revalidatePath("/event-auctions");
  return { ok: true, message: "Lot taken down. No one can bid on it now." };
}
