import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { supabaseService } from "@core/supabase/service";
import { isMissing, loadRows, type Loaded } from "@core/data/safe";
import { SIGNED_URL_SECONDS } from "../config/caps";
import { SOCIAL_BUCKET } from "../feed/social-data";

// S13 Stories (change file 20261219111200). Row security picks the stories a member may see; only those rows'
// files are then signed (with the server key, since the files sit in the owner's own folder).
export type TrayRow = { owner_id: string; name: string | null; latest: string; stories: number; unseen: number };
export type Story = { id: string; owner_id: string; media_path: string; media_kind: "photo" | "video"; caption: string | null; created_at: string; expires_at: string; url: string | null; views?: number };
export type Highlight = { id: string; title: string };
export type StoryDone = { ok: true } | { ok: false; error: string };
const COLS = "id,owner_id,media_path,media_kind,caption,created_at,expires_at";
const fail = (e: { message?: string; code?: string }): StoryDone => ({ ok: false, error: isMissing(e) ? "Stories aren't switched on yet." : /row-level security/.test(e.message ?? "") ? "Stories are switched off right now." : "That didn't save. Try again." });

async function signed(rows: Omit<Story, "url">[]): Promise<Story[]> {
  const svc = supabaseService();
  if (!svc || !rows.length) return rows.map((r) => ({ ...r, url: null }));
  const { data } = await svc.storage.from(SOCIAL_BUCKET).createSignedUrls(rows.map((r) => r.media_path), SIGNED_URL_SECONDS);
  const by = new Map((data ?? []).map((d) => [d.path, d.signedUrl]));
  return rows.map((r) => ({ ...r, url: by.get(r.media_path) ?? null }));
}

export async function tray(limit: number): Promise<Loaded<TrayRow>> {
  const sb = await supabaseServer();
  return loadRows<TrayRow>(sb.rpc("stories_tray", { p_limit: limit }));
}

// One member's live stories, oldest first; a viewer's look is counted, the owner gets the view counts.
export async function storiesOf(owner: string, me: string | null): Promise<Loaded<Story>> {
  const sb = await supabaseServer();
  const q = sb.from("stories").select(COLS).eq("owner_id", owner).gt("expires_at", new Date().toISOString()).order("created_at");
  const r = await loadRows<Omit<Story, "url">>(q);
  if (r.state !== "ok") return { rows: [], state: r.state };
  const rows = await signed(r.rows);
  if (me && me !== owner && rows.length) await sb.from("story_views").upsert(rows.map((s) => ({ story_id: s.id })), { onConflict: "story_id,viewer", ignoreDuplicates: true });
  if (me === owner && rows.length) {
    const v = await loadRows<{ story_id: string }>(sb.from("story_views").select("story_id").in("story_id", rows.map((s) => s.id)));
    for (const s of rows) s.views = v.rows.filter((x) => x.story_id === s.id).length;
  }
  return { rows, state: "ok" };
}

export async function highlightsOf(owner: string): Promise<Loaded<Highlight>> {
  const sb = await supabaseServer();
  return loadRows<Highlight>(sb.from("highlights").select("id,title").eq("owner_id", owner).order("created_at"));
}
export async function highlightStories(id: string): Promise<Story[]> {
  const sb = await supabaseServer();
  const r = await loadRows<{ stories: Omit<Story, "url"> | null }>(sb.from("highlight_items").select(`stories(${COLS})`).eq("highlight_id", id).order("added_at"));
  return signed(r.rows.flatMap((x) => (x.stories ? [x.stories] : [])));
}

export async function createStory(s: { media_path: string; media_kind: "photo" | "video"; caption: string | null; audience: string }): Promise<StoryDone> {
  const sb = await supabaseServer();
  const { error } = await sb.from("stories").insert(s);
  return error ? fail(error) : { ok: true };
}
export async function addToHighlight(storyId: string, title: string): Promise<StoryDone> {
  const sb = await supabaseServer();
  const found = await loadRows<{ id: string }>(sb.from("highlights").select("id").eq("title", title).limit(1));
  let id = found.rows[0]?.id;
  if (!id) {
    const { data, error } = await sb.from("highlights").insert({ title }).select("id").single();
    if (error) return fail(error);
    id = (data as { id: string }).id;
  }
  const { error } = await sb.from("highlight_items").upsert({ highlight_id: id, story_id: storyId }, { ignoreDuplicates: true });
  return error ? fail(error) : { ok: true };
}
