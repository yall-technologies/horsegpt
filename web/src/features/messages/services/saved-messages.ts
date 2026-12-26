import "server-only";
import { coverRows } from "../domain/cover-rows";
import type { SavedMessage } from "../domain/types";
import { rows } from "./rows";

export async function savedMessages() {
  const r = await rows<SavedMessage>("msg_saved_list");
  return { ...r, rows: coverRows(r.rows, "body") };
}
