import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { loadRows } from "@core/data/safe";
import { getMyPlanRow, getPlanRows } from "@features/plans-billing/server";

// W36 reads: the theme list, one chat's background, the number I saved for this person (no-signal texting), and my
// storage by chat and kind beside my plan's storage.
export type Theme = { key: string; label: string; color: string; ink: string; image_path: string | null; active: boolean };
export type ChatTheme = { key: string | null; color: string | null; ink: string | null; image_path: string | null; photo: string | null };
export type StorageRow = { thread_id: string; title: string | null; kind: "photos" | "videos" | "voice" | "files"; bytes: number; files: number };

export async function everywhereReads(what: { themes?: boolean; theme?: string; fallback?: string; storage?: boolean }) {
  const sb = await supabaseServer();
  const [themes, theme, fallback, storage, plan, plans] = await Promise.all([
    what.themes ? loadRows<Theme>(sb.rpc("dm_themes_list")) : null,
    what.theme ? loadRows<ChatTheme>(sb.rpc("dm_theme_get", { p_thread: what.theme })) : null,
    what.fallback ? sb.rpc("dm_text_fallback", { p_thread: what.fallback }) : null,
    what.storage ? loadRows<StorageRow>(sb.rpc("member_storage_by_chat")) : null,
    what.storage ? getMyPlanRow() : null,
    what.storage ? getPlanRows() : null,
  ]);
  const slug = plan?.plan_slug ?? "free";
  return {
    themes: themes?.rows ?? [],
    theme: theme?.rows[0] ?? null,
    fallback: typeof fallback?.data === "string" ? fallback.data : null,
    storage: storage ? { state: storage.state, rows: storage.rows.map((r) => ({ ...r, bytes: Number(r.bytes) })) } : null,
    planGb: plans?.find((p) => p.slug === slug)?.storage_gb ?? null,
  };
}
