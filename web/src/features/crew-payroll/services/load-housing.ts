import "server-only";
import { todayIn } from "@/lib/care-dates";
import { getTz } from "@core/config/tz";
import { db } from "@core/data/db";
import { loadRows } from "@core/data/safe";
import type { Book } from "@features/money";
import { LIST } from "../config/limits";
import { COLS, type Housing, type Stay } from "./rows";

export type NamedStay = Stay & { money_crew: { name: string } | null };
/** The places one crew lives in, who is in each, and who could move in. */
export async function loadHousing(book: Book) {
  const [{ sb }, tz] = await Promise.all([db(), getTz()]), today = todayIn(tz);
  const homes = sb.from("crew_housing").select(COLS.housing), crew = sb.from("money_crew").select("id,name").is("archived_at", null);
  const [h, c] = await Promise.all([
    loadRows<Housing>((book.barnId ? homes.eq("barn_id", book.barnId) : homes.is("barn_id", null).eq("created_by", book.ownerId)).order("name").limit(LIST.places)),
    loadRows<{ id: string; name: string }>((book.barnId ? crew.eq("barn_id", book.barnId) : crew.is("barn_id", null).eq("created_by", book.ownerId)).order("name").limit(LIST.people)),
  ]);
  const s = h.rows.length ? await loadRows<NamedStay>(sb.from("crew_stays").select(`${COLS.stay},money_crew(name)`).in("housing_id", h.rows.map((x) => x.id)).order("from_on", { ascending: false }).limit(LIST.people)) : { rows: [], state: "ok" as const };
  const places = h.rows.map((home) => {
    const stays = s.rows.filter((x) => x.housing_id === home.id), now = stays.filter((x) => !x.to_on || x.to_on >= today);
    return { home, now, past: stays.filter((x) => x.to_on && x.to_on < today), free: home.beds - now.filter((x) => x.from_on <= today).length };
  });
  return { today, places, crew: c.rows, failed: [h, c, s].some((r) => r.state !== "ok") };
}
export type HomeRow = Awaited<ReturnType<typeof loadHousing>>["places"][number];
