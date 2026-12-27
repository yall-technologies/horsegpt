"use server";
import { after, runDoor } from "@core/data/rows";
import { id, LOST, say, type FormResult } from "@core/forms/read";

export async function stopKey(_: FormResult, f: FormData): Promise<FormResult> {
  const key = id(f, "id");
  return key ? after(await runDoor("ag_key_stop", { p_key: key }), "This key is stopped.", "/knowledge/open-ag") : say(false, LOST);
}
