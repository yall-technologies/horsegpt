"use server";
import { send, told } from "@core/desk/call";
import { id, text, ticked } from "@core/desk/form";
import { STALE, wrong, type DeskResult } from "@core/desk/result";
import { MIN, oneBreak } from "../domain/site";

export async function saveNews(_: DeskResult, f: FormData): Promise<DeskResult> {
  const site = id(f, "site"), news = id(f, "news"), title = text(f, "title"), body = oneBreak(text(f, "body"));
  if (!site) return STALE;
  if (title.length < MIN.newsTitle) return wrong("Give it a longer headline.");
  if (!body) return wrong("Write the news first.");
  const shown = ticked(f, "shown");
  const r = await send("site_news_save", { p_site: site, p_news: news, p_title: title, p_body: body, p_shown: shown, p_drop: false });
  return told(r, shown ? "Saved. It shows on your website." : "Saved. It is hidden from visitors.", "/sites");
}
