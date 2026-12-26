import "server-only";
import { db, savedError, type Saved } from "@core/data/db";
import { loadRows, type Loaded } from "@core/data/safe";
import { MOST, cleanElements, type ArenaEl, type Layout, type LengthUnit } from "../domain/arena";
import { SIGN_IN, isUuid } from "./shared";

// Saved arena and course layouts (arena_layouts: a member sees and changes only their own).
export type SavedLayout = Layout & { id: string; updatedAt: string };
type LayoutRow = { id: string; name: string; kind: Layout["kind"]; unit: LengthUnit; width: number | string; length: number | string; stride: number | string; elements: unknown; updated_at: string };
const toLayout = (r: LayoutRow): SavedLayout => {
  const width = Number(r.width), length = Number(r.length);
  return { id: r.id, name: r.name, kind: r.kind, unit: r.unit, width, length, stride: Number(r.stride), elements: cleanElements(r.elements, { width, length }), updatedAt: r.updated_at };
};

export async function listLayouts(most: number): Promise<Loaded<SavedLayout>> {
  const { sb, userId } = await db();
  if (!userId) return { rows: [], state: "ok" };
  const r = await loadRows<LayoutRow>(sb.from("arena_layouts").select("id,name,kind,unit,width,length,stride,elements,updated_at")
    .eq("user_id", userId).order("updated_at", { ascending: false }).limit(most));
  return { rows: r.rows.map(toLayout), state: r.state };
}
export async function getLayout(id: string): Promise<{ layout: SavedLayout | null; state: Loaded<unknown>["state"] }> {
  if (!isUuid(id)) return { layout: null, state: "ok" };
  const { sb, userId } = await db();
  if (!userId) return { layout: null, state: "ok" };
  const r = await loadRows<LayoutRow>(sb.from("arena_layouts").select("id,name,kind,unit,width,length,stride,elements,updated_at").eq("id", id).eq("user_id", userId).limit(1));
  return { layout: r.rows[0] ? toLayout(r.rows[0]) : null, state: r.state };
}
const layoutCols = (l: Layout) => ({
  name: l.name.trim().slice(0, MOST.name) || "Untitled arena", kind: l.kind, unit: l.unit, width: l.width, length: l.length, stride: l.stride,
  elements: cleanElements(l.elements, l).map((e: ArenaEl) => ({ id: e.id, type: e.type, x: e.x, y: e.y, rot: e.rot, ...(e.label ? { label: e.label } : {}) })),
});
export async function countLayouts(): Promise<number> {
  const { sb, userId } = await db();
  if (!userId) return 0;
  const { count } = await sb.from("arena_layouts").select("id", { count: "exact", head: true }).eq("user_id", userId);
  return count ?? 0;
}
export async function addLayout(l: Layout): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId) return SIGN_IN;
  const { data, error } = await sb.from("arena_layouts").insert({ user_id: userId, ...layoutCols(l) }).select("id").single();
  if (error || !data) return savedError(error, "addLayout");
  return { ok: true, id: (data as { id: string }).id };
}
export async function updateLayout(id: string, l: Layout): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId) return SIGN_IN;
  const { data, error } = await sb.from("arena_layouts").update(layoutCols(l)).eq("id", id).eq("user_id", userId).select("id");
  if (error) return savedError(error, "updateLayout");
  if (!data?.length) return { ok: false, error: "That layout is gone. It may have been deleted on another device." };
  return { ok: true, id };
}
export async function renameLayout(id: string, name: string): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId) return SIGN_IN;
  const { error } = await sb.from("arena_layouts").update({ name: name.trim().slice(0, MOST.name) }).eq("id", id).eq("user_id", userId);
  if (error) return savedError(error, "renameLayout");
  return { ok: true, id };
}
export async function deleteLayout(id: string): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId) return SIGN_IN;
  const { error } = await sb.from("arena_layouts").delete().eq("id", id).eq("user_id", userId);
  if (error) return savedError(error, "deleteLayout");
  return { ok: true, id };
}
