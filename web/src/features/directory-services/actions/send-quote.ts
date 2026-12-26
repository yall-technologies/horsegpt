"use server";
import { isId, no, STALE, told, type BizAction } from "../data/form";
import { send } from "../data/call";
import { boxes, quoteLines, text } from "../domain/form-parts";

export const sendQuote: BizAction = async (_, f) => {
  const page = text(f, "page"), ask = text(f, "ask");
  if (!isId(page) || !isId(ask)) return STALE;
  if (f.get("pass") === "yes") return told(await send("biz_quote_send", { p_page: page, p_ask: ask, p: { pass: true } }), "Told them you can't take this one.");
  const lines = quoteLines(f);
  if (!lines.ok) return no(lines.error);
  return told(await send("biz_quote_send", { p_page: page, p_ask: ask, p: { lines: lines.value, ...boxes(f, ["note", "when_text", "good_until"]) } }), "Quote sent.");
};
