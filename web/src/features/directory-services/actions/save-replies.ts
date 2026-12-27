"use server";
import { isId, STALE, told, type BizAction } from "../data/form";
import { text } from "../domain/form-parts";
import { savePage } from "../data/save-page";

export const saveReplies: BizAction = async (_, f) => {
  const page = text(f, "page");
  if (!isId(page)) return STALE;
  return told(await savePage(page, { replies: text(f, "replies").split("\n").map((l) => l.trim()).filter(Boolean) }), "Saved. They show under each new request.");
};
