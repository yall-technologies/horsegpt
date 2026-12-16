"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { cleanElements, cloverleaf, jumpCourse, type Layout } from "@/lib/arena";
import { addLayout, deleteLayout, getUnits, renameLayout, updateLayout } from "@/lib/data/riding";

// Arena and course layouts: make one (blank or from a template), save, rename, delete.
export type ActionResult = { ok: boolean; message: string };
const isUuid = (s: string) => /^[0-9a-f-]{36}$/i.test(s);
const OFFLINE = "No signal, or the server didn't answer. Nothing was saved: try again.";

export async function createLayoutAction(_: ActionResult | null, f: FormData): Promise<ActionResult> {
  let id: string | null = null;
  try {
    const metric = (await getUnits()).distance === "km";
    const unit = metric ? "m" : "ft";
    const t = String(f.get("template") ?? "blank");
    const l: Layout = t === "barrels" ? cloverleaf({ unit }) : t === "jumps" ? jumpCourse({ unit })
      : { name: "My arena", kind: "custom", unit, width: metric ? 40 : 120, length: metric ? 80 : 240, stride: metric ? 3.7 : 12, elements: [] };
    const r = await addLayout(l);
    if (!r.ok) return { ok: false, message: r.error };
    id = r.id;
    revalidatePath("/arena");
  } catch { return { ok: false, message: OFFLINE }; }
  redirect(`/arena/${id}`);
}

const num = (v: unknown, lo: number, hi: number) => { const n = Number(v); return Number.isFinite(n) && n >= lo && n <= hi ? n : null; };

export async function saveLayoutAction(id: string, l: Layout): Promise<ActionResult> {
  try {
    if (!isUuid(id)) return { ok: false, message: "That layout is gone." };
    const width = num(l.width, 10, 2000), length = num(l.length, 10, 2000), stride = num(l.stride, 1, 50);
    if (width == null || length == null) return { ok: false, message: "Arena width and length are between 10 and 2000." };
    if (stride == null) return { ok: false, message: "Stride length is between 1 and 50." };
    const name = String(l.name ?? "").trim().slice(0, 80);
    if (!name) return { ok: false, message: "Give the layout a name." };
    const kind = (["barrels", "jumps", "poles", "custom"] as const).find((k) => k === l.kind) ?? "custom";
    const clean: Layout = { name, kind, unit: l.unit === "m" ? "m" : "ft", width, length, stride, elements: cleanElements(l.elements, { width, length }) };
    const r = await updateLayout(id, clean);
    if (!r.ok) return { ok: false, message: r.error };
    revalidatePath("/arena");
    revalidatePath(`/arena/${id}`);
    return { ok: true, message: `Saved "${name}".` };
  } catch { return { ok: false, message: OFFLINE }; }
}

export async function renameLayoutAction(id: string, name: string): Promise<ActionResult> {
  try {
    const n = name.trim().slice(0, 80);
    if (!isUuid(id)) return { ok: false, message: "That layout is gone." };
    if (!n) return { ok: false, message: "Give the layout a name." };
    const r = await renameLayout(id, n);
    if (!r.ok) return { ok: false, message: r.error };
    revalidatePath("/arena");
    return { ok: true, message: `Renamed to "${n}".` };
  } catch { return { ok: false, message: OFFLINE }; }
}

export async function deleteLayoutAction(id: string): Promise<ActionResult> {
  try {
    if (!isUuid(id)) return { ok: false, message: "That layout is gone." };
    const r = await deleteLayout(id);
    if (!r.ok) return { ok: false, message: r.error };
    revalidatePath("/arena");
    return { ok: true, message: "Layout deleted." };
  } catch { return { ok: false, message: OFFLINE }; }
}
