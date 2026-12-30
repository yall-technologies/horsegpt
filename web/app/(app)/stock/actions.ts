"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { addHealth, addStock, addUse, deleteRow, deleteStock, updateStock, type StockIn } from "@/lib/data/stock";
import { STOCK_KINDS, STOCK_SEXES, STOCK_STATUSES, STOCK_USES, isOneOf } from "@/lib/stock-use";
import { addDays, isYmd, todayIn } from "@/lib/care-dates";
import { getTz } from "@core/config/tz";
import { WHY_WORDS, readNumber } from "@/lib/read-number";

// Writes from the stock screens. Each returns plain words for the form to show.
export type FormResult = { ok: boolean; message: string } | null;
const str = (f: FormData, k: string, max = 300) => String(f.get(k) ?? "").trim().slice(0, max);
const uuid = (s: string) => (/^[0-9a-f-]{36}$/i.test(s) ? s : null);

function readStock(f: FormData): StockIn | string {
  const tag = str(f, "tag", 30);
  const kind = str(f, "kind", 12);
  const useFor = str(f, "useFor", 20);
  const sex = str(f, "sex", 12);
  const born = str(f, "born", 10);
  const weight = str(f, "weight", 20);
  const max = Number(str(f, "maxRuns", 3) || 8);
  if (!tag) return "Type its tag or ear tag number.";
  if (!isOneOf(STOCK_KINDS, kind)) return "Pick what kind of animal it is.";
  const kindOther = str(f, "kindOther", 60);
  if (kind === "other" && !kindOther) return "Type what kind of animal it is, like llama, horse-barn cat or emu.";
  if (useFor && !isOneOf(STOCK_USES, useFor)) return "Pick what it's used for.";
  if (sex && !isOneOf(STOCK_SEXES, sex)) return "Pick its sex.";
  const bornOn = /^\d{4}-\d{2}$/.test(born) ? `${born}-01` : born;
  if (bornOn && !isYmd(bornOn)) return "Pick the month it was born, or leave it empty.";
  const lb = weight ? readNumber(weight, { min: 1, max: 4000 }) : null;
  if (lb && !lb.ok) return WHY_WORDS[lb.why];
  if (!Number.isInteger(max) || max < 1 || max > 100) return "Most runs a day is a number from 1 to 100.";
  return { tag, kind, kind_other: kind === "other" ? kindOther : null, use_for: useFor || null, sex: sex || null, born_on: bornOn || null, color: str(f, "color", 40) || null,
    weight_lb: lb ? Math.round(lb.value) : null, notes: str(f, "notes", 2000) || null, max_runs_per_day: max, for_sale: f.get("forSale") === "on" };
}

export async function addStockAction(_: FormResult, f: FormData): Promise<FormResult> {
  const s = readStock(f);
  if (typeof s === "string") return { ok: false, message: s };
  const r = await addStock(s);
  if (!r.ok) return { ok: false, message: r.error };
  revalidatePath("/stock");
  redirect(`/stock/${r.id}?added=1`);
}

export async function editStockAction(_: FormResult, f: FormData): Promise<FormResult> {
  const id = uuid(str(f, "id"));
  if (!id) return { ok: false, message: "That animal isn't on your list any more." };
  const s = readStock(f);
  if (typeof s === "string") return { ok: false, message: s };
  const r = await updateStock(id, s);
  if (!r.ok) return { ok: false, message: r.error };
  revalidatePath("/stock"); revalidatePath(`/stock/${id}`);
  return { ok: true, message: `Saved ${s.tag}.` };
}

export async function statusAction(_: FormResult, f: FormData): Promise<FormResult> {
  const id = uuid(str(f, "id"));
  const status = str(f, "status", 12);
  const on = str(f, "on", 10);
  if (!id) return { ok: false, message: "That animal isn't on your list any more." };
  if (!isOneOf(STOCK_STATUSES, status)) return { ok: false, message: "Pick a status." };
  const tz = await getTz();
  const r = await updateStock(id, { status, status_on: isYmd(on) ? on : todayIn(tz), ...(status === "sold" || status === "retired" || status === "died" ? { for_sale: false } : {}) });
  if (!r.ok) return { ok: false, message: r.error };
  revalidatePath("/stock"); revalidatePath(`/stock/${id}`);
  return { ok: true, message: "Status saved." };
}

export async function addUseAction(_: FormResult, f: FormData): Promise<FormResult> {
  const id = uuid(str(f, "id"));
  const day = str(f, "day", 10);
  const runs = Number(str(f, "runs", 4));
  if (!id) return { ok: false, message: "That animal isn't on your list any more." };
  const today = todayIn(await getTz());
  if (!isYmd(day) || day > addDays(today, 1)) return { ok: false, message: "Pick the day it was used (today or before)." };
  if (!Number.isInteger(runs) || runs < 1 || runs > 200) return { ok: false, message: "Runs is a number from 1 to 200." };
  const r = await addUse({ stockId: id, usedOn: day, runs, what: str(f, "what", 80) || null, notes: str(f, "notes", 500) || null });
  if (!r.ok) return { ok: false, message: r.error };
  revalidatePath(`/stock/${id}`); revalidatePath("/stock");
  return { ok: true, message: `Logged ${runs} ${runs === 1 ? "run" : "runs"}.` };
}

export async function addHealthAction(_: FormResult, f: FormData): Promise<FormResult> {
  const id = uuid(str(f, "id"));
  const day = str(f, "day", 10);
  const note = str(f, "note", 2000);
  if (!id) return { ok: false, message: "That animal isn't on your list any more." };
  if (!isYmd(day)) return { ok: false, message: "Pick the date." };
  if (!note) return { ok: false, message: "Type what you noticed or did." };
  const r = await addHealth({ stockId: id, notedOn: day, note });
  if (!r.ok) return { ok: false, message: r.error };
  revalidatePath(`/stock/${id}`);
  return { ok: true, message: "Health note saved." };
}

export async function deleteLineAction(f: FormData): Promise<void> {
  const id = uuid(str(f, "row"));
  const stock = uuid(str(f, "id"));
  const table = str(f, "table", 20) === "health" ? "stock_health_notes" : "stock_use_log";
  if (!id || !stock) return;
  await deleteRow(table, id);
  revalidatePath(`/stock/${stock}`); revalidatePath("/stock");
}

export async function deleteStockAction(f: FormData): Promise<void> {
  const id = uuid(str(f, "id"));
  if (!id) return;
  const r = await deleteStock(id);
  revalidatePath("/stock");
  if (r.ok) redirect("/stock?deleted=1");
}
