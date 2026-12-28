"use server";
import { send, told } from "@core/desk/call";
import { id } from "@core/desk/form";
import { STALE, type DeskResult } from "@core/desk/result";

export async function dropNews(_: DeskResult, f: FormData): Promise<DeskResult> {
  const site = id(f, "site"), news = id(f, "news");
  if (!site || !news) return STALE;
  return told(await send("site_news_save", { p_site: site, p_news: news, p_title: null, p_body: null, p_drop: true }), "Deleted.", "/sites");
}
