"use server";
import { appCall } from "../services/app-call";

/** One entry, or everything the member saved in this app when no entry is named. */
export async function deleteMadeEntry(app: string, entry: string | null) {
  return appCall<number>("mini_app_entry_delete", { p_app: app, p_entry: entry });
}
