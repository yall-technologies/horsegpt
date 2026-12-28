"use server";
import { send, told } from "@core/desk/call";
import { id, text } from "@core/desk/form";
import { STALE, wrong, type DeskResult } from "@core/desk/result";
import { CLUB_WORDS } from "../domain/words";

export async function sendUpdate(_: DeskResult, f: FormData): Promise<DeskResult> {
  const group = id(f, "group"), body = text(f, "body");
  if (!group) return STALE;
  if (!body) return wrong("Type what you want to tell them.");
  return told(await send("club_update_send", { p_group: group, p_camp: id(f, "camp"), p_body: body }, CLUB_WORDS), "Sent.", "/clubs");
}
