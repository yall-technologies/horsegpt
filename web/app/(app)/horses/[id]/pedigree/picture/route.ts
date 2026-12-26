import { NextResponse } from "next/server";
import { treeSizes } from "@features/my-horses";
import { drawPedigree, loadPedigree, pedigreeRules } from "@features/my-horses/server";
import { fmtDay, todayIn } from "@/lib/care-dates";
import { getHorse, getHorseAccess } from "@/lib/data/horses";
import { getTz } from "@core/config/tz";
import { getMe } from "@core/supabase/server";

const SIGNED_OUT = 401;
const MISSING = 404;
const NOT_READY = 503;

/** One horse's pedigree as a picture file, with only what this member may read. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await getMe())) return new NextResponse("Sign in again.", { status: SIGNED_OUT });
  const ref = decodeURIComponent((await params).id);
  const sp = new URL(req.url).searchParams;
  const [access, { horse }, rules] = await Promise.all([getHorseAccess(ref), getHorse(ref, sp.get("name") ?? undefined), pedigreeRules()]);
  if (!horse) return new NextResponse("That horse wasn't found.", { status: MISSING });
  const { depth } = treeSizes(sp.get("back") ?? undefined, rules.first, rules.most);
  const { byPath, problem } = await loadPedigree(horse, horse.source === "member" ? access.animalId : null, depth);
  if (problem) return new NextResponse("Part of the pedigree didn't load. Try again in a minute.", { status: NOT_READY });
  const file = `${horse.name.replace(/[^A-Za-z0-9]+/g, "-").replace(/^-|-$/g, "") || "horse"}-pedigree.png`;
  return drawPedigree({ name: horse.callName || horse.name, byPath, depth, date: fmtDay(todayIn(await getTz())),
    headers: { "content-disposition": `attachment; filename="${file}"`, "cache-control": "private, no-store" } });
}
