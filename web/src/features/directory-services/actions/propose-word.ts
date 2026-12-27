"use server";
import { told, type BizAction } from "../data/form";
import { send } from "../data/call";
import { list, text } from "../domain/form-parts";
import { savePage } from "../data/save-page";

/** A word that isn't on the list yet: it works on this page now, for everybody once staff agree. */
export const proposeWord: BizAction = async (_, f) => told(await send("biz_term_propose", { p_list: text(f, "list"), p_label: text(f, "label") }), "Added to your list. Tick it and save. Other businesses can use it once staff agree.");
