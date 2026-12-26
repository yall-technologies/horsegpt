"use server";
import { revalidatePath } from "next/cache";
import { updateLayout } from "../data/arena-layouts";
import { LAYOUT_KINDS, MOST, SIDE_LIMITS, STRIDE_LIMITS, cleanElements, type Layout } from "../domain/arena";
import type { ActionResult } from "../services/keep-layout";
import { OFFLINE, isUuid } from "../domain/form";

export type SaveResult = ActionResult & { updatedAt?: string; changed?: boolean };
const no = (message: string): SaveResult => ({ ok: false, message });
const between = (v: unknown, b: { min: number; max: number }) => { const n = Number(v); return Number.isFinite(n) && n >= b.min && n <= b.max ? n : null; };

/** seenAt: when this device last saw the layout saved. Null saves over a newer copy (the member chose to). */
export async function saveLayoutAction(id: string, l: Layout, seenAt: string | null): Promise<SaveResult> {
  try {
    if (!isUuid(id)) return no("That layout is gone.");
    const width = between(l.width, SIDE_LIMITS), length = between(l.length, SIDE_LIMITS), stride = between(l.stride, STRIDE_LIMITS);
    if (width == null || length == null) return no(`Arena width and length are between ${SIDE_LIMITS.min} and ${SIDE_LIMITS.max}.`);
    if (stride == null) return no(`Stride length is between ${STRIDE_LIMITS.min} and ${STRIDE_LIMITS.max}.`);
    const name = String(l.name ?? "").trim().slice(0, MOST.name);
    if (!name) return no("Give the layout a name.");
    if (Array.isArray(l.elements) && l.elements.length > MOST.elements) return no(`Up to ${MOST.elements} items in one arena.`);
    const kind = LAYOUT_KINDS.find((k) => k === l.kind) ?? "custom";
    const clean: Layout = { name, kind, unit: l.unit === "m" ? "m" : "ft", width, length, stride, elements: cleanElements(l.elements, { width, length }) };
    const r = await updateLayout(id, clean, seenAt);
    if (!r.ok) return { ...no(r.error), changed: r.changed };
    revalidatePath("/arena", "layout");
    return { ok: true, message: `Saved "${name}".`, updatedAt: r.updatedAt };
  } catch { return no(OFFLINE); }
}
