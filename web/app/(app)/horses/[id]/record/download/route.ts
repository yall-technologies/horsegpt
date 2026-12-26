import { NextResponse } from "next/server";
import { recordFile } from "@features/my-horses";
import { loadRecord } from "@features/my-horses/server";
import { getHorseAccess } from "@/lib/data/horses";
import { getMe } from "@core/supabase/server";

const SIGNED_OUT = 401;
const MISSING = 404;
const NOT_READY = 503;

/** One horse's full record as a spreadsheet file. Row rules decide what is in it, the same as on the screen. */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await getMe())) return new NextResponse("Sign in again.", { status: SIGNED_OUT });
  const ref = decodeURIComponent((await params).id);
  const access = await getHorseAccess(ref);
  const record = access.animalId ? await loadRecord(ref, access.animalId) : null;
  if (!record) return new NextResponse("That horse wasn't found.", { status: MISSING });
  if (record.failed) return new NextResponse("Part of the record didn't load. Try again in a minute.", { status: NOT_READY });
  const file = `${record.horse.name.replace(/[^A-Za-z0-9]+/g, "-").replace(/^-|-$/g, "") || "horse"}-record.csv`;
  return new NextResponse(recordFile(record.facts, record.items), { headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="${file}"`, "cache-control": "private, no-store" } });
}
