import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { call } from "./call";

// W36 writes: a chat's background (a listed theme or my own photo in this chat), Admin's theme list (logged), and
// clearing my own uploads by chat and kind (the file store's rule lets me remove only my own folder).
type In = { thread?: string | null; key?: string | null; photo?: string | null; kind?: string | null;
  theme?: { key: string; label: string; color: string; ink: string | null; image: string | null; sort: number; active: boolean } };
const REMOVE_BATCH = 100;

export async function everywhereTool(tool: "theme" | "theme_save" | "clear", i: In) {
  if (tool === "theme") return call<null>("dm_theme_set", { p_thread: i.thread, p_key: i.key ?? null, p_photo: i.photo ?? null });
  if (tool === "theme_save") {
    const t = i.theme;
    return call<null>("dm_theme_save", { p_key: t?.key, p_label: t?.label, p_color: t?.color, p_ink: t?.ink, p_image: t?.image, p_sort: t?.sort, p_active: t?.active });
  }
  const paths = await call<string[]>("dm_storage_paths", { p_thread: i.thread ?? null, p_kind: i.kind ?? null });
  if (!paths.ok) return paths;
  const sb = await supabaseServer();
  const list = (paths.data ?? []).filter((p): p is string => typeof p === "string");
  for (let n = 0; n < list.length; n += REMOVE_BATCH) {
    const { error } = await sb.storage.from("dm-media").remove(list.slice(n, n + REMOVE_BATCH));
    if (error) return { ok: false as const, error: "Some files didn't clear. Try again." };
  }
  return { ok: true as const, data: list.length };
}
