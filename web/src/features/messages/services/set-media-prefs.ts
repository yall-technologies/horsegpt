import "server-only";
import { call } from "./call";

// Saves my low-data and HD choices (horsegpt.dm_media_prefs_set).
export const setMediaPrefs = (lowData: boolean, hdDefault: boolean) =>
  call<null>("dm_media_prefs_set", { p_low_data: lowData, p_hd_default: hdDefault });
