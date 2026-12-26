import "server-only";
import { loadRows } from "@core/data/safe";
import { supabaseServer } from "@core/supabase/server";
import { memberHandles } from "@/lib/data/handles";
import { toCards } from "@/lib/data/social";
import { ask } from "./call";

export type TrayItem = { owner: string; page: boolean; name: string; slug: string | null; stories: number; unseen: number; newest: string; mine: boolean };
export const storyTray = () => ask<TrayItem>("story_tray");
export const storyHighlights = (owner: string) => ask<{ name: string; stories: number }>("story_highlights", { p_owner: owner });

export async function storiesOf(owner: string, highlight: string | null) {
  const sb = await supabaseServer();
  return toCards(await loadRows(sb.rpc("story_cards", { p_owner: owner, p_highlight: highlight })));
}

export type StoryViewer = { user_id: string; name: string; handle: string | null; seen_at: string };
export async function storyViewers(post: string): Promise<StoryViewer[]> {
  const r = await ask<Omit<StoryViewer, "handle">>("story_viewers", { p_post: post });
  const handles = await memberHandles(r.rows.map((v) => v.user_id));
  return r.rows.map((v) => ({ ...v, handle: handles.get(v.user_id) ?? null }));
}
