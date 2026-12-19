import "server-only";
import { call } from "./call";

// My low-data and HD choices (horsegpt.dm_media_prefs; both start off).
export type MediaPrefs = { lowData: boolean; hdDefault: boolean };

export async function mediaPrefs(): Promise<MediaPrefs> {
  const r = await call<{ low_data: boolean; hd_default: boolean }[]>("dm_media_prefs", {});
  const row = r.ok ? r.data[0] : undefined;
  return { lowData: row?.low_data ?? false, hdDefault: row?.hd_default ?? false };
}
