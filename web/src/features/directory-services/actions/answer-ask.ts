"use server";
import { isId, STALE, told, type BizAction } from "../data/form";
import { send } from "../data/call";
import { text } from "../domain/form-parts";

const SAID: Record<string, string> = { accept: "You said yes. They can see it now.", decline: "Turned down.", close: "Closed. Nobody else can send a quote." };
export const answerAsk: BizAction = async (_, f) => {
  const what = text(f, "what"), quote = text(f, "quote");
  return isId(text(f, "ask")) && SAID[what] ? told(await send("biz_ask_answer", { p_ask: text(f, "ask"), p_what: what, p_quote: quote || null }), SAID[what]) : STALE;
};
