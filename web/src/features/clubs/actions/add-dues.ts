"use server";
import { send, told } from "@core/desk/call";
import { cents, id, maybe, text } from "@core/desk/form";
import { STALE, wrong, type DeskResult } from "@core/desk/result";
import { CLUB_WORDS } from "../domain/words";

export async function addDues(_: DeskResult, f: FormData): Promise<DeskResult> {
  const group = id(f, "group"), amount = cents(f, "amount"), due = maybe(f, "due"), what = text(f, "what");
  if (!group) return STALE;
  if (what.length < 2) return wrong("Type what it's for, like Season dues.");
  if (amount === "bad" || !amount) return wrong("Type the dollars like 25 or 25.50.");
  if (!due) return wrong("Pick the day it's due.");
  const sent = await send<number>("club_dues_add", { p_group: group, p_rider: id(f, "rider"), p_what: what, p_cents: amount, p_due: due }, CLUB_WORDS);
  const n = sent.ok ? sent.data : 0;
  return told(sent, n === 0 ? "Nobody new. They already have this one for that day." : n === 1 ? "Added for 1 rider." : `Added for ${n} riders.`, "/clubs");
}
