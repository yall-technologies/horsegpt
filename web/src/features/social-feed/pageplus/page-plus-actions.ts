"use server";
import { revalidatePath } from "next/cache";
import { getMe } from "@core/supabase/server";
import { CAP_LINE, CAP_LONG } from "../config/caps";
import { isUuid } from "../domain/social-core";
import { BUTTON_KINDS } from "./page-buttons";
import { addBulletin, addButton, hideRec, recommend, removeRow } from "./page-plus-data";

// Server actions for W38. Row security and the triggers decide who may do each.
export type PageState = { error?: string; done?: string };
const s = (f: FormData, k: string, cap = CAP_LINE) => String(f.get(k) ?? "").trim().slice(0, cap);
const KINDS = new Set<string>(BUTTON_KINDS);

export async function pagePlusAction(_: PageState, f: FormData): Promise<PageState> {
  if (!(await getMe())) return { error: "Sign in again." };
  const page = s(f, "page"), item = s(f, "item"), what = s(f, "do");
  if (!isUuid(page)) return { error: "Reload the page and try again." };
  const until = Date.parse(s(f, "expires_at"));
  const r =
    what === "recommend" ? await recommend(page, f.get("yes") === "1", s(f, "body", CAP_LONG) || null)
    : what === "hide" && isUuid(item) ? await hideRec(item, f.get("hide") === "1")
    : what === "button" && KINDS.has(s(f, "kind")) && s(f, "label") ? await addButton(page, s(f, "kind"), s(f, "label"), s(f, "target") || null)
    : what === "bulletin" && s(f, "title") ? await addBulletin(page, s(f, "title"), s(f, "body", CAP_LONG) || null, f.get("pinned") === "1", Number.isNaN(until) ? null : new Date(until).toISOString())
    : what === "remove_button" && isUuid(item) ? await removeRow("page_buttons", item)
    : what === "remove_bulletin" && isUuid(item) ? await removeRow("bulletin_posts", item)
    : { ok: false as const, error: "Fill in the form first." };
  if (!r.ok) return { error: r.error };
  revalidatePath(`/profiles/${s(f, "slug")}`, "layout");
  return { done: "Saved." };
}
