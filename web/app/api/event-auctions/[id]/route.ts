import { NextResponse } from "next/server";
import { getMe } from "@/lib/supabase/server";
import { bidHistory, getLot, lotPhase } from "@/lib/data/event-auctions";
import { minNextBid } from "@/lib/auction";

// Live state of one lot for the bid panel (polled every few seconds while bidding is open). Signed-in members only.
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const me = await getMe();
  if (!me) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const { id } = await params;
  const { lot, state } = await getLot(id);
  if (!lot) return NextResponse.json({ error: state === "error" ? "Can't read this lot right now." : "Not found." }, { status: state === "error" ? 503 : 404 });
  const hist = await bidHistory(id);
  return NextResponse.json({
    highBidCents: lot.high_bid_cents, bidCount: lot.bid_count, endsAt: lot.ends_at, status: lot.status, result: lot.result,
    phase: lotPhase(lot, new Date()), minNext: minNextBid({ highBidCents: lot.high_bid_cents, startingCents: lot.starting_cents, incrementCents: lot.increment_cents }),
    youHigh: lot.high_bidder_id === me.userId, history: hist.rows.slice(0, 20),
  }, { headers: { "Cache-Control": "no-store" } });
}
