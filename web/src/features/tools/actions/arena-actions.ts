"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { addLayout, countLayouts, deleteLayout, getLayout, renameLayout, updateLayout } from "../data/arena-layouts";
import { isUuid } from "../data/shared";
import { getUnits } from "../data/units";
import { LAYOUT_KINDS, MOST, cleanElements, type Layout } from "../domain/arena";
import { fromTemplate } from "../domain/arena-templates";
import { loadToolsRules } from "../services/load-tools-rules";
import { OFFLINE } from "./shared";

// Arena and course layouts: make one (blank, from a template or a copy), save, rename, delete.
export type ActionResult = { ok: boolean; message: string };
const GONE = { ok: false, message: "That layout is gone." };
const no = (message: string): ActionResult => ({ ok: false, message });
const SIDE = { min: 10, max: 2000 };
const STRIDE = { min: 1, max: 50 };
const between = (v: unknown, b: { min: number; max: number }) => { const n = Number(v); return Number.isFinite(n) && n >= b.min && n <= b.max ? n : null; };

/** Adds one, unless the member already keeps as many as Admin allows. */
async function keep(l: Layout): Promise<{ id: string } | ActionResult> {
  const [{ layoutsMax }, have] = await Promise.all([loadToolsRules(), countLayouts()]);
  if (have >= layoutsMax) return no(`You have ${layoutsMax} layouts, as many as you can keep. Delete one first.`);
  const r = await addLayout(l);
  if (!r.ok) return no(r.error);
  revalidatePath("/arena");
  return { id: r.id };
}

export async function createLayoutAction(_: ActionResult | null, f: FormData): Promise<ActionResult> {
  let made: Awaited<ReturnType<typeof keep>>;
  try {
    made = await keep(fromTemplate(String(f.get("template") ?? "blank"), (await getUnits()) === "metric" ? "m" : "ft"));
  } catch { return no(OFFLINE); }
  if (!("id" in made)) return made;
  redirect(`/arena/${made.id}`);
}

export async function copyLayoutAction(id: string): Promise<ActionResult> {
  try {
    const { layout } = await getLayout(id);
    if (!layout) return GONE;
    const ending = " copy";
    const name = `${layout.name.slice(0, MOST.name - ending.length)}${ending}`;
    const made = await keep({ ...layout, name });
    return "id" in made ? { ok: true, message: `Made "${name}".` } : made;
  } catch { return no(OFFLINE); }
}

export async function saveLayoutAction(id: string, l: Layout): Promise<ActionResult> {
  try {
    if (!isUuid(id)) return GONE;
    const width = between(l.width, SIDE), length = between(l.length, SIDE), stride = between(l.stride, STRIDE);
    if (width == null || length == null) return no(`Arena width and length are between ${SIDE.min} and ${SIDE.max}.`);
    if (stride == null) return no(`Stride length is between ${STRIDE.min} and ${STRIDE.max}.`);
    const name = String(l.name ?? "").trim().slice(0, MOST.name);
    if (!name) return no("Give the layout a name.");
    if (Array.isArray(l.elements) && l.elements.length > MOST.elements) return no(`Up to ${MOST.elements} items in one arena.`);
    const kind = LAYOUT_KINDS.find((k) => k === l.kind) ?? "custom";
    const clean: Layout = { name, kind, unit: l.unit === "m" ? "m" : "ft", width, length, stride, elements: cleanElements(l.elements, { width, length }) };
    const r = await updateLayout(id, clean);
    if (!r.ok) return no(r.error);
    revalidatePath("/arena", "layout");
    return { ok: true, message: `Saved "${name}".` };
  } catch { return no(OFFLINE); }
}

export async function renameLayoutAction(id: string, name: string): Promise<ActionResult> {
  try {
    const n = name.trim().slice(0, MOST.name);
    if (!isUuid(id)) return GONE;
    if (!n) return no("Give the layout a name.");
    const r = await renameLayout(id, n);
    if (!r.ok) return no(r.error);
    revalidatePath("/arena");
    return { ok: true, message: `Renamed to "${n}".` };
  } catch { return no(OFFLINE); }
}

export async function deleteLayoutAction(id: string): Promise<ActionResult> {
  try {
    if (!isUuid(id)) return GONE;
    const r = await deleteLayout(id);
    if (!r.ok) return no(r.error);
    revalidatePath("/arena");
    return { ok: true, message: "Layout deleted." };
  } catch { return no(OFFLINE); }
}
