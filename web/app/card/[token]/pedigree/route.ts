import { NextResponse } from "next/server";
import { cardPedigree, drawPedigree, pedigreeRules } from "@features/my-horses/server";
import { DEFAULT_TZ, fmtDay, todayIn } from "@/lib/care-dates";

const MISSING = 404;
const NOT_READY = 503;
const CACHE_SECONDS = 300;

/** A card's pedigree as one picture. The card's link is the key, and only a card with sire and dam ticked has one. */
export async function GET(_: Request, { params }: { params: Promise<{ token: string }> }) {
  const { first } = await pedigreeRules();
  const found = await cardPedigree((await params).token, first);
  if (found === "down") return new NextResponse("The pedigree didn't load. Try again in a minute.", { status: NOT_READY, headers: { "cache-control": "no-store" } });
  if (!found) return new NextResponse("There is no pedigree at this link.", { status: MISSING, headers: { "cache-control": "no-store" } });
  return drawPedigree({ name: found.name, byPath: found.byPath, depth: first, date: fmtDay(todayIn(DEFAULT_TZ)), headers: { "cache-control": `public, max-age=${CACHE_SECONDS}` } });
}
