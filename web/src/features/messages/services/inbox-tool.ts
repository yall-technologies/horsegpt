import "server-only";
import { call } from "./call";

// My own inbox sorting: a folder (make, rename, remove, put a chat in or take it out) and Spam / Not spam
// (horsegpt.dm_folder_save, dm_folder_remove, dm_folder_put, dm_spam_set). Only my own view changes.
type In = { folder?: string | null; name?: string; keyword?: string; thread?: string; on?: boolean };

export function inboxTool(tool: "folder_save" | "folder_remove" | "folder_put" | "spam", i: In) {
  if (tool === "folder_save") return call<string>("dm_folder_save", { p_folder: i.folder ?? null, p_name: i.name, p_keyword: i.keyword ?? null });
  if (tool === "folder_remove") return call<string>("dm_folder_remove", { p_folder: i.folder });
  if (tool === "folder_put") return call<string>("dm_folder_put", { p_folder: i.folder, p_thread: i.thread, p_in: Boolean(i.on) });
  return call<string>("dm_spam_set", { p_thread: i.thread, p_on: Boolean(i.on) });
}
