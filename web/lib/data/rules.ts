import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { loadRows, type Loaded } from "@core/data/safe";

// Reads and writes for the Rules area: loaded rulebook passages (the same knowledge_search the chat's
// search_rules_and_results tool uses), members' saved patterns, and racing partnerships on a member's horse.

export type Passage = {
  chunk_id: string; source_id: string; heading: string | null; body: string; rank: number;
  title: string; publisher: string | null; year: number | null; url: string; kind: string;
};

// Search loaded rulebooks. With `only` (an association's short name), keeps passages whose source names it.
export async function searchRules(q: string, only?: string): Promise<Loaded<Passage>> {
  const query = q.trim().slice(0, 200);
  if (query.length < 2) return { rows: [], state: "ok" };
  const sb = await supabaseServer();
  const res = await loadRows<Passage>(sb.rpc("knowledge_search", { p_q: query, p_limit: only ? 20 : 8 }));
  if (!only || res.state !== "ok") return res;
  const needle = only.toLowerCase();
  return { ...res, rows: res.rows.filter((r) => `${r.publisher ?? ""} ${r.title}`.toLowerCase().includes(needle)).slice(0, 8) };
}

// Short excerpt around the first matching word, for result cards.
export function excerpt(body: string, q: string, len = 320) {
  const words = q.toLowerCase().split(/\W+/).filter((w) => w.length > 2);
  const lower = body.toLowerCase();
  const at = words.map((w) => lower.indexOf(w)).filter((i) => i >= 0).sort((a, b) => a - b)[0] ?? 0;
  const start = Math.max(0, at - 80);
  const cut = body.slice(start, start + len).trim();
  return `${start > 0 ? "… " : ""}${cut}${start + len < body.length ? " …" : ""}`;
}

// ---------------------------------------------------------------------------
// Saved patterns (horsegpt.saved_patterns, private to the member).
export type SavedPattern = {
  id: string; title: string; discipline: string | null; link_url: string | null; file_path: string | null;
  file_name: string | null; note: string | null; created_at: string; file_url?: string | null;
};

export async function listSavedPatterns(): Promise<Loaded<SavedPattern>> {
  const sb = await supabaseServer();
  const res = await loadRows<SavedPattern>(sb.from("saved_patterns")
    .select("id,title,discipline,link_url,file_path,file_name,note,created_at").order("created_at", { ascending: false }).limit(50));
  const paths = res.rows.map((r) => r.file_path).filter((p): p is string => !!p);
  if (paths.length) {
    const { data } = await sb.storage.from("records").createSignedUrls(paths, 600);
    const byPath = new Map((data ?? []).map((d) => [d.path, d.signedUrl]));
    res.rows = res.rows.map((r) => ({ ...r, file_url: r.file_path ? byPath.get(r.file_path) ?? null : null }));
  }
  return res;
}

// ---------------------------------------------------------------------------
// Racing partnerships on a member's horse ("a-<uuid>" refs only).
export type Partner = { seq: number; name: string; share_pct: number; is_managing: boolean };
export type Partnership = { name: string; expense_note: string | null; updated_at: string; partners: Partner[] };

export const animalIdOf = (ref: string) => (/^a-[0-9a-f-]{36}$/.test(ref) ? ref.slice(2) : null);

export async function getPartnership(animalId: string): Promise<{ state: Loaded<Partnership>["state"]; partnership: Partnership | null; canEdit: boolean }> {
  const sb = await supabaseServer();
  const [head, partners, edit] = await Promise.all([
    loadRows<Omit<Partnership, "partners">>(sb.from("racing_partnerships").select("name,expense_note,updated_at").eq("animal_id", animalId).maybeSingle()),
    loadRows<Partner>(sb.from("racing_partners").select("seq,name,share_pct,is_managing").eq("animal_id", animalId).order("seq")),
    sb.rpc("racing_can_edit", { p_animal: animalId }),
  ]);
  const state = head.state !== "ok" ? head.state : partners.state;
  const canEdit = edit.data === true;
  if (state !== "ok" || !head.rows[0]) return { state, partnership: null, canEdit };
  return { state, canEdit, partnership: { ...head.rows[0], partners: partners.rows.map((p) => ({ ...p, share_pct: Number(p.share_pct) })) } };
}
