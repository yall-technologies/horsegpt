"use server";
import { revalidatePath } from "next/cache";
import { supabaseServer } from "@core/supabase/server";
import type { FormState } from "../components/reason-form";
import { checkArticle, slugFrom } from "../domain/help-article";
import { isId } from "../domain/suggestion-answer";
import { adminReason } from "./admin-reason";
import { staffSave } from "./staff-save";

export async function helpSaveAction(_: FormState, f: FormData): Promise<FormState> {
  const r = await adminReason(f);
  if ("error" in r) return r;
  const read = (k: string) => String(f.get(k) ?? "").trim();
  const id = read("id");
  if (id && !isId(id)) return { error: "Reload the page and try again." };
  // An article keeps its address for good; only a new one gets it from the title.
  const article = { slug: id ? read("slug") : slugFrom(read("title")), title: read("title"), body: read("body"), area: read("area"),
    screen_path: read("screen_path"), sort: read("sort"), published: f.get("published") === "on", search_words: read("search_words") };
  const bad = checkArticle(article);
  if (bad) return { error: bad };
  if (!id) {
    const sb = await supabaseServer();
    const { data } = await sb.from("help_articles").select("id").eq("slug", article.slug).limit(1);
    if (data?.length) return { error: "There is already an article with that title. Change the title a little." };
  }
  const saved = await staffSave("admin_help_save", { p_id: id || null, p_article: { ...article, sort: Number(article.sort) }, p_reason: r.reason },
    { path: "/admin/help", done: article.published ? "Saved. It is on the help page." : "Saved. It is hidden from the help page." });
  if (saved.done) revalidatePath("/help");
  return saved;
}
