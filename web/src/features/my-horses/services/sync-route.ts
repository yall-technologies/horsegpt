import "server-only";
import { NextResponse } from "next/server";
import { getMe, supabaseServer } from "@core/supabase/server";
import { saveHorseFields } from "./horse-save";
import { track } from "./track";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const KINDS = new Set(["horse_update"]);
const MOST_FIELDS = 40;
const FIELD_TEXT = 2000;
type Op = { op: string; kind: string; made_at?: string; fields: Record<string, string> };

// POST /api/my-horses/sync: the phone sends what it saved while offline. Each send carries an id the phone made, so
// a repeat (signal dropped after the save) gets the first answer and never saves twice (sync_ops).
export async function syncRoute(req: Request) {
  const me = await getMe();
  if (!me) return NextResponse.json({ error: "Sign in again." }, { status: 401 });
  const body = (await req.json().catch(() => null)) as { ops?: Op[]; waiting_over_day?: number } | null;
  const ops = Array.isArray(body?.ops) ? body.ops.slice(0, MOST_FIELDS) : [];
  const sb = await supabaseServer();
  const out: { op: string; ok: boolean; error?: string }[] = [];
  for (const o of ops) {
    if (!o || !UUID.test(String(o.op)) || !KINDS.has(String(o.kind)) || typeof o.fields !== "object") { out.push({ op: String(o?.op ?? ""), ok: false, error: "Not a send this screen makes." }); continue; }
    const animal = String(o.fields.animal ?? "");
    const begin = await sb.rpc("sync_op_begin", { p_op: o.op, p_animal: UUID.test(animal) ? animal : null, p_kind: o.kind, p_made_at: o.made_at ?? null });
    if (begin.error) { out.push({ op: o.op, ok: false, error: "That didn't send. Try again." }); continue; }
    const b = begin.data as { repeat: boolean; result?: { ok: boolean; error?: string } };
    if (b.repeat) { void track("repeat_sends"); out.push({ op: o.op, ...(b.result ?? { ok: true }) }); continue; }
    const form = new FormData();
    for (const [k, v] of Object.entries(o.fields).slice(0, MOST_FIELDS)) form.set(k, String(v).slice(0, FIELD_TEXT));
    const error = await saveHorseFields(me, form);
    const result = error ? { ok: false, error } : { ok: true };
    await sb.rpc("sync_op_finish", { p_op: o.op, p_result: result });
    out.push({ op: o.op, ...result });
  }
  const waiting = Number(body?.waiting_over_day);
  if (Number.isInteger(waiting) && waiting > 0) void track("offline_queue", "", waiting);
  return NextResponse.json({ results: out });
}
