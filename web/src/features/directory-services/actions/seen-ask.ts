"use server";
import { isId } from "../data/form";
import { send } from "../data/call";

export async function seenAsk(page: string, askId: string): Promise<void> {
  if (isId(page) && isId(askId)) await send("biz_ask_seen", { p_page: page, p_ask: askId });
}
