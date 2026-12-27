"use server";
import { runSave } from "@features/money/server";
import { id as idIn, say, type FormResult } from "@core/forms/read";
import { BOXES, FILE } from "../config/limits";
import { takeOut } from "../services/loss-files";

/** The phone sends the files straight to private storage; this puts them on the loss. One that can't go on is taken out of storage again. */
export async function photoAddAction(f: FormData): Promise<FormResult> {
  const id = idIn(f, "id"), names = f.getAll("file_name").map(String), paths = f.getAll("file_path").map(String).slice(0, FILE.max);
  if (!id) return say(false, "That loss is gone. Reload the page.");
  if (!paths.length) return say(false, "Pick a photo or a paper first.");
  return runSave("photo add", async (sb, userId) => {
    for (const [i, path] of paths.entries()) {
      const { error } = await sb.rpc("fund_photo_add", { p_loss: id, p_path: path, p_name: (names[i] ?? "File").slice(0, BOXES.paper) });
      if (error) {
        await takeOut(paths.slice(i), userId);
        return { error, message: "" };
      }
    }
    return { message: "Added." };
  });
}
