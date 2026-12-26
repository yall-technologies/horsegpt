"use server";
import { isUuid } from "@/lib/social-core";
import type { ActionResult } from "@/components/community/action-form";
import { send } from "../data/call";
import { field, STALE, told } from "../data/form";

const DONE: Record<string, string> = { ask: "Asked. You follow them now, and you're friends once they say yes.", yes: "You're friends now.", no: "Turned down. They aren't told.", take_back: "Taken back." };

export async function friendAsk(_: ActionResult, form: FormData): Promise<ActionResult> {
  const who = field(form, "person"), what = field(form, "what");
  return isUuid(who) && what in DONE ? told(await send("friend_ask", { p_user: who, p_what: what }), DONE[what] ?? "") : STALE;
}
