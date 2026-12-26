"use server";
import type { EntryData } from "../domain/blocks";
import { appCall } from "../services/app-call";

export async function saveMadeEntry(app: string, entry: string | null, data: EntryData) {
  return appCall<string>("mini_app_entry_save", { p_app: app, p_entry: entry, p_data: data });
}
