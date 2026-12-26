import "server-only";
import { db } from "@core/data/db";
import { loadRows, isMissing, type Loaded } from "@core/data/safe";

// Cattle and other stock (not horses), for what the chat adds and logs. The screens are in features/cattle-stock. Tables (horsegpt, migration 20261216340000): stock_animals, stock_use_log,
// stock_health_notes. Owner-only rows.

export type Stock = {
  id: string; tag: string; kind: string; kind_other: string | null; use_for: string | null; sex: string | null; born_on: string | null; color: string | null;
  weight_lb: number | null; notes: string | null; max_runs_per_day: number; status: string; status_on: string | null; for_sale: boolean; created_at: string;
};
export type Saved = { ok: true; id: string } | { ok: false; error: string };

const COLS = "id,tag,kind,kind_other,use_for,sex,born_on,color,weight_lb,notes,max_runs_per_day,status,status_on,for_sale,created_at";

function writeError(e: { code?: string; message?: string } | null, where: string): { ok: false; error: string } {
  console.error(`[stock] ${where}:`, e?.message ?? e);
  if (isMissing(e)) return { ok: false, error: "Stock records aren't switched on yet. Nothing was lost: try again later." };
  if (/stock_animals_tag_idx|duplicate key/.test(e?.message ?? "")) return { ok: false, error: "You already have an animal with that tag." };
  return { ok: false, error: "That didn't save. Check your signal and try again." };
}

export async function listStock(): Promise<Loaded<Stock>> {
  const { sb, userId } = await db();
  if (!userId) return { rows: [], state: "ok" };
  return loadRows<Stock>(sb.from("stock_animals").select(COLS).eq("owner_id", userId).order("status").order("tag").limit(2000));
}

export type StockIn = {
  tag: string; kind: string; kind_other?: string | null; use_for: string | null; sex: string | null; born_on: string | null; color: string | null;
  weight_lb: number | null; notes: string | null; max_runs_per_day: number; for_sale: boolean;
};

export async function addStock(s: StockIn): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId) return { ok: false, error: "Sign in again to save." };
  const { data, error } = await sb.from("stock_animals").insert({ ...s, owner_id: userId }).select("id").single();
  if (error || !data) return writeError(error, "addStock");
  return { ok: true, id: (data as { id: string }).id };
}

export async function deleteStock(id: string): Promise<Saved> {
  const { sb, userId } = await db();
  const { error } = await sb.from("stock_animals").delete().eq("id", id).eq("owner_id", userId ?? "");
  if (error) return writeError(error, "deleteStock");
  return { ok: true, id };
}

export async function addUse(u: { stockId: string; usedOn: string; runs: number; what: string | null; notes: string | null }): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId) return { ok: false, error: "Sign in again to save." };
  const { data, error } = await sb.from("stock_use_log").insert({ stock_id: u.stockId, owner_id: userId, used_on: u.usedOn, runs: u.runs, what: u.what, notes: u.notes })
    .select("id").single();
  if (error || !data) return writeError(error, "addUse");
  return { ok: true, id: (data as { id: string }).id };
}

export async function deleteRow(table: "stock_use_log" | "stock_health_notes", id: string): Promise<Saved> {
  const { sb, userId } = await db();
  const { error } = await sb.from(table).delete().eq("id", id).eq("owner_id", userId ?? "");
  if (error) return writeError(error, `delete ${table}`);
  return { ok: true, id };
}
