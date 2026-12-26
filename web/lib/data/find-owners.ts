"use server";
import type { CoachHit } from "@/app/(app)/coaching/actions";
import { searchParties } from "@/lib/data/page-people";

// Type-to-search for the owner screens, in the shape PersonPicker shows. The handle is a party id ("u:..." or "p:...").
type Found = { hits: CoachHit[]; error?: string };
async function find(q: string, pages: boolean): Promise<Found> {
  const r = await searchParties(q);
  if (r.state !== "ok") return { hits: [], error: "Search didn't work. Check your signal and try again." };
  return { hits: r.rows.filter((p) => pages || p.kind === "person")
    .map((p) => ({ handle: p.party_id, name: p.name, place: [p.kind === "business" ? "Business" : null, p.detail].filter(Boolean).join(" · ") })) };
}
/** Members and business pages: both can hold a share. */
export async function findOwners(q: string): Promise<Found> { return find(q, true); }
/** Members only: a whole horse is handed to a person. */
export async function findBuyers(q: string): Promise<Found> { return find(q, false); }
