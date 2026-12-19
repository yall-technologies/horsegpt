import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { loadRows } from "@core/data/safe";
import { fail, type Done } from "../feed/social-data";
import { memberHandles } from "../people/handles";

// Corral W38 (S22): page buttons, recommendations, bulletins, pages I can act as, and which page spoke on a comment.
export type PageButton = { id: string; kind: string; label: string; target: string | null };
export type Bulletin = { id: string; title: string; body: string | null; pinned: boolean; expires_at: string | null; created_at: string };
export type Rec = { id: string; author: string; name: string; handle: string | null; recommends: boolean; body: string | null; hidden: boolean; mine: boolean };
export type PagePlus = { buttons: PageButton[]; bulletins: Bulletin[]; recs: Rec[]; yes: number; total: number; manager: boolean };
export type PageRef = { id: string; name: string };
type Sb = Awaited<ReturnType<typeof supabaseServer>>;

async function run(fn: (sb: Sb) => PromiseLike<{ error: { code?: string; message?: string } | null }>): Promise<Done> {
  try {
    const { error } = await fn(await supabaseServer());
    if (!error) return { ok: true, data: null };
    return /duplicate key/.test(error.message ?? "") ? { ok: false, error: "You already recommended this page. Edit yours instead." } : fail(error);
  } catch {
    return { ok: false, error: "That didn't save. Try again." };
  }
}

export async function pagePlus(profileId: string, me: string | null): Promise<PagePlus> {
  const sb = await supabaseServer();
  const [b, n, r, s, m] = await Promise.all([
    loadRows<PageButton>(sb.from("page_buttons").select("id, kind, label, target").eq("profile_id", profileId).order("position")),
    loadRows<Bulletin>(sb.from("bulletin_posts").select("id, title, body, pinned, expires_at, created_at").eq("profile_id", profileId).order("pinned", { ascending: false }).order("created_at", { ascending: false })),
    loadRows<{ id: string; author: string; recommends: boolean; body: string | null; hidden_at: string | null }>(sb.from("recommendations").select("id, author, recommends, body, hidden_at").eq("profile_id", profileId).order("created_at", { ascending: false })),
    loadRows<{ yes: number; total: number }>(sb.rpc("page_recommend_score", { p_profile: profileId })),
    loadRows<{ id: string }>(sb.rpc("my_managed_pages")),
  ]);
  const ids = r.rows.map((x) => x.author);
  const [cards, h] = await Promise.all([
    Promise.all([...new Set(ids)].map((u) => loadRows<{ user_id: string; display_name: string }>(sb.rpc("member_card", { p_user: u })))),
    memberHandles(ids),
  ]);
  const names = new Map(cards.flatMap((c) => c.rows.map((x) => [x.user_id, x.display_name] as const)));
  return {
    buttons: b.rows, bulletins: n.rows, yes: s.rows[0]?.yes ?? 0, total: s.rows[0]?.total ?? 0, manager: m.rows.some((x) => x.id === profileId),
    recs: r.rows.map((x) => ({ id: x.id, author: x.author, name: names.get(x.author) ?? "Member", handle: h.get(x.author) ?? null, recommends: x.recommends, body: x.body, hidden: !!x.hidden_at, mine: x.author === me })),
  };
}
export async function managedPages(): Promise<PageRef[]> {
  const sb = await supabaseServer();
  return (await loadRows<PageRef>(sb.rpc("my_managed_pages"))).rows.map((p) => ({ id: p.id, name: p.name }));
}
export async function commentActors(postId: string): Promise<Map<string, { name: string; slug: string | null }>> {
  const sb = await supabaseServer();
  const r = await loadRows<{ comment_id: string; page_name: string; page_slug: string | null }>(sb.rpc("comment_actors", { p_post: postId }));
  return new Map(r.rows.map((x) => [x.comment_id, { name: x.page_name, slug: x.page_slug }]));
}
export const recommend = (profile: string, yes: boolean, body: string | null) =>
  run((sb) => sb.from("recommendations").upsert({ profile_id: profile, recommends: yes, body }, { onConflict: "profile_id,author" }));
export const hideRec = (id: string, hide: boolean) => run((sb) => sb.from("recommendations").update({ hidden_at: hide ? new Date().toISOString() : null }).eq("id", id));
export const addButton = (profile: string, kind: string, label: string, target: string | null) => run((sb) => sb.from("page_buttons").insert({ profile_id: profile, kind, label, target }));
export const addBulletin = (profile: string, title: string, body: string | null, pinned: boolean, expires_at: string | null) =>
  run((sb) => sb.from("bulletin_posts").insert({ profile_id: profile, title, body, pinned, expires_at }));
export const removeRow = (table: "page_buttons" | "bulletin_posts", id: string) => run((sb) => sb.from(table).delete().eq("id", id));
