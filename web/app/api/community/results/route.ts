import { NextResponse } from "next/server";
import { z } from "zod";
import { getMe } from "@core/supabase/server";
import { CSV_MAX_ROWS } from "@/lib/csv-results";
import { addCommunityResults } from "@/lib/data/community";

const MAX_BYTES = 10 * 1024 * 1024;
const s = (n: number) => z.string().max(n).nullable();
const Row = z.object({
  line: z.number().int().positive(), horse: z.string().trim().min(1).max(120), rider: s(120), owner: s(120),
  place: z.number().int().positive().max(9999).nullable(), tie: z.boolean(), time: s(20), money: z.number().nonnegative().max(10_000_000).nullable(),
  className: s(120), division: s(40), date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(), event: s(200), sire: s(120), dam: s(120), regNo: s(40),
});
const Event = z.object({ id: z.string().uuid().nullable().optional(), name: z.string().max(200), date: z.string().max(10).nullable().optional() });

// POST multipart: results a member mapped from a spreadsheet (method csv) or typed in (method typed),
// with the sheet or a proof photo. Saved as Pending; the backend sets trust and checks duplicates.
export async function POST(req: Request) {
  const me = await getMe();
  if (!me) return NextResponse.json({ error: "Sign in to add results." }, { status: 401 });
  const form = await req.formData().catch(() => null);
  if (!form) return NextResponse.json({ error: "That didn't arrive. Try again." }, { status: 400 });
  const method = String(form.get("method") ?? "");
  if (method !== "csv" && method !== "typed") return NextResponse.json({ error: "Try again from the Add results page." }, { status: 400 });
  let rowsIn: unknown, eventIn: unknown;
  try { rowsIn = JSON.parse(String(form.get("rows") ?? "[]")); eventIn = JSON.parse(String(form.get("event") ?? "{}")); } catch { return NextResponse.json({ error: "Those rows didn't arrive whole. Try again." }, { status: 400 }); }
  const rows = z.array(Row).min(1).max(CSV_MAX_ROWS).safeParse(rowsIn);
  const event = Event.safeParse(eventIn);
  if (!rows.success || !event.success) return NextResponse.json({ error: "Some rows have values we can't read. Check the preview and try again." }, { status: 400 });
  if (rows.data.some((r) => !r.event || !r.date)) return NextResponse.json({ error: "Every result needs an event name and a date." }, { status: 400 });
  const file = form.get("file");
  const f = file instanceof File && file.size > 0 ? file : null;
  if (f && f.size > MAX_BYTES) return NextResponse.json({ error: `${f.name} is over 10 MB.` }, { status: 413 });
  const r = await addCommunityResults(me.userId, method, { id: event.data.id ?? null, name: event.data.name, date: event.data.date ?? null }, rows.data, f);
  if (!r.ok) return NextResponse.json({ error: r.error, missing: r.missing }, { status: r.missing ? 503 : 400 });
  return NextResponse.json(r.data);
}
