"use server";
import { isId, STALE, told, type BizAction } from "../data/form";
import { boxes, list, money, text, whole } from "../domain/form-parts";
import { savePage } from "../data/save-page";

/** Taking clients, what kind of business, its words and how it takes money. */
export const saveBasics: BizAction = async (_, f) => {
  const page = text(f, "page");
  if (!isId(page)) return STALE;
  return told(await savePage(page, {
    ...boxes(f, ["accepting", "accepting_note"]), categories: list(f, "categories"), tags: list(f, "tags"), pays: list(f, "pays"),
    since_year: whole(f, "since_year"), takes_quotes: f.get("takes_quotes") === "on", closed: f.get("closed") === "on",
  }), "Saved. It's on your page now.");
};
