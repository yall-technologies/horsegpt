"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { adminTool } from "../services/admin-tool";
import { LONG_TEXT, NAME_TEXT, NOTE_TEXT, SHORT_TEXT } from "../domain/text-limits";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const s = (f: FormData, k: string, n: number) => String(f.get(k) ?? "").trim().slice(0, n);
const n = (f: FormData, k: string) => { const v = Number(f.get(k)); return Number.isInteger(v) ? v : null; };
const PAGES = new Set(["/admin/my-horses/lists", "/admin/my-horses/words", "/admin/my-horses/fixes"]);

// Admin Studio > My Horses: save a helper preset, a source rank, a locked field, a word label, or settle a fix.
export async function myHorsesAdminAction(form: FormData) {
  const back = s(form, "back", NOTE_TEXT);
  const page = back.split("?")[0] ?? "";
  if (!PAGES.has(page)) return;
  const tool = s(form, "tool", SHORT_TEXT);
  const err = tool === "preset" ? await adminTool("preset", { p_key: s(form, "key", SHORT_TEXT), p_label: s(form, "label", SHORT_TEXT), p_tie_role: s(form, "tie_role", SHORT_TEXT),
      p_level: s(form, "level", SHORT_TEXT), p_health_all: form.get("health_all") === "on", p_health_areas: form.getAll("health_areas").map(String), p_money: form.get("money") === "on",
      p_days: n(form, "days"), p_sees: s(form, "sees", NOTE_TEXT), p_sort: n(form, "sort") ?? 0, p_active: form.get("active") === "on" })
    : tool === "rank" ? await adminTool("rule", { p_kind: "rank", p_key: s(form, "grp", SHORT_TEXT), p_source: s(form, "source", SHORT_TEXT), p_rank: n(form, "rank"), p_locks: null, p_active: true })
    : tool === "lock" ? await adminTool("rule", { p_kind: "lock", p_key: s(form, "field", SHORT_TEXT), p_source: null, p_rank: null, p_locks: form.getAll("locks_when").map(String), p_active: form.get("active") === "on" })
    : tool === "word" ? await adminTool("word", { p_list: s(form, "list", SHORT_TEXT), p_key: s(form, "key", SHORT_TEXT), p_language: s(form, "language", SHORT_TEXT),
      p_label: s(form, "label", NAME_TEXT), p_aliases: s(form, "aliases", LONG_TEXT).split(",").map((x) => x.trim()).filter(Boolean), p_active: true })
    : tool === "fix" && UUID.test(s(form, "fix", SHORT_TEXT)) ? await adminTool("fix", { p_fix: s(form, "fix", SHORT_TEXT), p_accept: form.get("accept") === "1", p_note: s(form, "note", NOTE_TEXT) || null })
    : "That didn't save. Try again.";
  revalidatePath(page);
  redirect(`${back}${back.includes("?") ? "&" : "?"}${err ? `error=${encodeURIComponent(err)}` : "saved=1"}`);
}
