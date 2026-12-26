import "server-only";
import { listShares } from "@/lib/data/care-share";
import { supabaseServer } from "@core/supabase/server";
import { loadRows } from "@core/data/safe";

type Note = { id: string; writer_name: string; clinic: string | null; body: string; saved_record_id: string | null; created_at: string };
type Raw = {
  id: string; path: string; label: string | null; files: string[]; notes_open: boolean; expires_at: string; revoked_at: string | null; created_at: string;
  health_share_views: { what: "opened" | "file"; seen_at: string }[]; health_share_notes: Note[];
};
export type LinkNote = { id: string; from: string; clinic: string | null; body: string; at: string; recordId: string | null };
export type HealthLink = { id: string; path: string; label: string | null; files: number; notesOpen: boolean; expiresAt: string; live: boolean; madeAt: string; opens: string[]; notes: LinkNote[] };

const COLUMNS = "id,path,label,files,notes_open,expires_at,revoked_at,created_at,health_share_views(what,seen_at),health_share_notes(id,writer_name,clinic,body,saved_record_id,created_at)";
const toLink = (r: Raw): HealthLink => ({
  id: r.id, path: r.path, label: r.label, files: r.files.length, notesOpen: r.notes_open, expiresAt: r.expires_at, live: !r.revoked_at && Date.parse(r.expires_at) > Date.now(), madeAt: r.created_at,
  opens: r.health_share_views.filter((v) => v.what === "opened").map((v) => v.seen_at).sort().reverse(),
  notes: r.health_share_notes.map((n) => ({ id: n.id, from: n.writer_name, clinic: n.clinic, body: n.body, at: n.created_at, recordId: n.saved_record_id })).sort((a, b) => b.at.localeCompare(a.at)),
});

/** The links I made for one horse, newest first: who opened each, and every note that came back. */
export async function linksFor(animalId: string, most: number) {
  const sb = await supabaseServer();
  const read = await loadRows<Raw>(sb.from("health_shares").select(COLUMNS).eq("animal_id", animalId).order("created_at", { ascending: false }).limit(most));
  return { ...read, rows: read.rows.map(toLink) };
}

/** Links made before they were written down: they still work until they run out, and can be taken back. */
export async function olderLinks() {
  const kept = await listShares();
  if (!kept.length) return [];
  const sb = await supabaseServer();
  const known = await loadRows<{ path: string }>(sb.from("health_shares").select("path").in("path", kept.map((k) => k.path)));
  const paths = new Set(known.rows.map((r) => r.path));
  return known.state === "ok" ? kept.filter((k) => !paths.has(k.path)) : [];
}

/** Notes from my links that I haven't put on the horse yet, across all my horses. */
export async function waitingNotes(most: number) {
  const sb = await supabaseServer();
  return loadRows<Note & { health_shares: { animal_id: string } }>(sb.from("health_share_notes").select("id,writer_name,clinic,body,saved_record_id,created_at,health_shares!inner(animal_id)")
    .is("saved_record_id", null).order("created_at", { ascending: false }).limit(most));
}
