"use server";
import { send, told } from "@core/desk/call";
import { id, text } from "@core/desk/form";
import { STALE, type DeskResult } from "@core/desk/result";
import { CLUB_WORDS } from "../domain/words";

export async function checkService(_: DeskResult, f: FormData): Promise<DeskResult> {
  const entry = id(f, "entry"), ok = text(f, "ok") === "yes";
  if (!entry) return STALE;
  return told(await send("club_service_check", { p_entry: entry, p_ok: ok }, CLUB_WORDS), ok ? "Counted." : "Not counted. The family can see that.", "/clubs");
}
