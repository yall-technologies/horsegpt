"use server";
import { send, told } from "@core/desk/call";
import { id } from "@core/desk/form";
import { STALE, type DeskResult } from "@core/desk/result";

export async function dropKit(_: DeskResult, f: FormData): Promise<DeskResult> {
  const kit = id(f, "kit");
  return kit ? told(await send("kit_drop", { p_kit: kit }), "Taken off. Its printed code no longer opens your page.", "/business/studio") : STALE;
}
