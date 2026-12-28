"use server";
import { send, told } from "@core/desk/call";
import { id } from "@core/desk/form";
import { STALE, type DeskResult } from "@core/desk/result";
import { CLUB_WORDS } from "../domain/words";

export async function dropEntry(_: DeskResult, f: FormData): Promise<DeskResult> {
  const entry = id(f, "entry");
  if (!entry) return STALE;
  return told(await send("club_entry_drop", { p_entry: entry }, CLUB_WORDS), "Taken off.", "/clubs");
}
