"use server";
import { revalidatePath } from "next/cache";
import { isYmd } from "@/lib/care-dates";
import { isAdminNow } from "@features/admin-support/server";
import { db, savedError } from "@core/data/db";
import { healthListRows } from "../data/lists";
import { LIST_INFO, keyFor, readListData } from "../domain/list-fields";
import { LIST_KEYS, type ListKey } from "../domain/lists";
import type { ActionResult } from "../domain/result";

const LABEL = 120, SOURCE = 200, URL_MAX = 500, STEP = 10;

/** Admin adds or changes one line on a health list. Every screen goes by it from the next page on. */
export async function saveListRowAction(_: ActionResult, f: FormData): Promise<ActionResult> {
  if (!(await isAdminNow())) return { ok: false, message: "Only admins can change these lists." };
  const text = (k: string, max: number) => String(f.get(k) ?? "").trim().slice(0, max), list = text("list", LABEL) as ListKey, id = text("id", LABEL);
  if (!LIST_KEYS.includes(list)) return { ok: false, message: "That list isn't here any more." };
  const rows = (await healthListRows()).rows.filter((r) => r.list === list), old = rows.find((r) => r.id === id);
  if ((id && !old) || (!id && LIST_INFO[list].fixed)) return { ok: false, message: "That line isn't here any more. Reload the page." };
  const label = text("label", LABEL), url = text("source_url", URL_MAX), checked = text("checked_on", LABEL), data = readListData(list, f, old?.data);
  if (!label) return { ok: false, message: "Give it a name." };
  if (typeof data === "string") return { ok: false, message: data };
  if (url && !/^https:\/\/[^\s]+$/.test(url)) return { ok: false, message: "The link to the source must start with https://." };
  if (checked && !isYmd(checked)) return { ok: false, message: "Pick the day it was checked." };
  const { sb, userId } = await db();
  const row = { label, data, source_label: text("source_label", SOURCE) || null, source_url: url || null, checked_on: checked || null, active: f.get("active") === "1", updated_by: userId, updated_at: new Date().toISOString() };
  const { error } = old ? await sb.from("health_lists").update(row).eq("id", old.id)
    : await sb.from("health_lists").insert({ ...row, list, key: keyFor(label, rows.map((r) => r.key)), sort: Math.max(0, ...rows.map((r) => r.sort)) + STEP });
  if (error) return { ok: false, message: savedError(error, "saveListRow").error };
  for (const p of ["/health", "/care", "/horses"]) revalidatePath(p, "layout");
  return { ok: true, message: `Saved: ${label}${row.active ? "" : ". It's off, so members don't see it"}.` };
}
