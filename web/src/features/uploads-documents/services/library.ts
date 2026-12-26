import "server-only";
import { cache } from "react";
import { loadRows, type Loaded } from "@core/data/safe";
import { liveNumbers } from "@core/policy/live";
import { supabaseServer } from "@core/supabase/server";
import type { LibraryPaper, MissingPaper, PaperKind, PaperShare, View } from "../domain/library";

export type LibraryAsk = { view: Exclude<View, "missing">; words: string; kind: string | null; horse: string | null; page: number };

/** One page of the member's papers, and whether there are more after it. */
export async function findPapers(ask: LibraryAsk): Promise<Loaded<LibraryPaper> & { more: boolean }> {
  const [sb, { paper_page_size: size }] = await Promise.all([supabaseServer(), liveNumbers(["paper_page_size"])]);
  const shown = size * ask.page;
  const r = await loadRows<LibraryPaper>(sb.rpc("papers_find", {
    p_view: ask.view, p_words: ask.words || null, p_kind: ask.kind, p_animal: ask.horse, p_limit: size + 1, p_offset: shown - size,
  }));
  return { ...r, rows: r.rows.slice(0, size), more: r.rows.length > size };
}

/** One paper the member may see, its own or one shared with them. */
export async function getPaper(id: string): Promise<{ paper: LibraryPaper & { file_path: string; note: string | null; barn_id: string | null } | null; failed: boolean }> {
  const sb = await supabaseServer();
  const row = await sb.from("uploads").select("id,batch_id,title,file_name,file_path,mime_type,size_bytes,kind_detected,kind_hint,status,animal_id,visibility,barn_id,pinned_at,retake_tip,note,owner_id,created_at,undone_at").eq("id", id).maybeSingle();
  if (row.error) return { paper: null, failed: true };
  const u = row.data as (Record<string, string | null> & { size_bytes: number }) | null;
  if (!u) return { paper: null, failed: false };
  const { data: me } = await sb.auth.getUser();
  const mine = u.owner_id === me.user?.id;
  const kind = u.kind_detected ?? u.kind_hint ?? "unknown";
  const [label, horse, ends] = await Promise.all([
    sb.from("record_types").select("label").eq("code", kind).maybeSingle(),
    u.animal_id ? sb.from("animals").select("name,barn_name").eq("id", u.animal_id).maybeSingle() : null,
    sb.from("upload_fields").select("value,fixed_value").eq("upload_id", id).in("field", ["care.expires_on", "membership.expires_on"]).in("decision", ["pending", "confirmed", "fixed"]).limit(1).maybeSingle(),
  ]);
  const h = horse?.data as { name: string; barn_name: string | null } | null;
  const e = ends.data as { value: string | null; fixed_value: string | null } | null;
  const endsOn = e?.fixed_value ?? e?.value ?? null;
  return { failed: false, paper: {
    id, batch_id: u.batch_id ?? null, name: u.title?.trim() || u.file_name || "File", file_name: u.file_name ?? null, file_path: u.file_path!, mime_type: u.mime_type!, size_bytes: Number(u.size_bytes),
    kind, kind_label: (label.data as { label: string } | null)?.label ?? null, status: u.status as LibraryPaper["status"], animal_id: u.animal_id ?? null, animal_name: h ? h.barn_name?.trim() || h.name : null,
    visibility: u.visibility as LibraryPaper["visibility"], barn_id: u.barn_id ?? null, ends_on: endsOn && /^\d{4}-\d{2}-\d{2}$/.test(endsOn) ? endsOn : null, pinned: Boolean(u.pinned_at), retake_tip: u.retake_tip ?? null,
    lines_waiting: 0, shares: 0, mine, owner_name: null, note: mine ? u.note ?? null : null, created_at: u.created_at!, undone_at: u.undone_at ?? null,
  } };
}

export async function missingPapers(): Promise<Loaded<MissingPaper>> {
  return loadRows<MissingPaper>((await supabaseServer()).rpc("papers_missing"));
}
export async function sharesOf(id: string): Promise<Loaded<PaperShare>> {
  return loadRows<PaperShare>((await supabaseServer()).rpc("upload_shares_of", { p_upload: id }));
}
export type Room = { used_bytes: number; files: number; limit_gb: number | null };
export async function paperRoom(): Promise<Room | null> {
  return (await loadRows<Room>((await supabaseServer()).rpc("papers_room"))).rows[0] ?? null;
}
/** Every kind of paper, by name. Photos and videos of a horse are kinds too. */
export const paperKinds = cache(async (): Promise<PaperKind[]> =>
  (await loadRows<PaperKind>((await supabaseServer()).from("record_types").select("code,label").neq("code", "unknown").order("sort").order("label"))).rows);
/** The kinds that have a list of lines, so they can be typed in by hand. */
export async function typeableKinds(): Promise<string[]> {
  const r = await loadRows<{ record_type: string }>((await supabaseServer()).from("format_profiles").select("record_type").eq("active", true));
  return [...new Set(r.rows.map((x) => x.record_type))];
}
/** What the paper says, checked or still waiting, for its own page. */
export type ReadLine = { id: string; field: string; label: string | null; grp: string; value: string | null; fixed_value: string | null; decision: string };
export async function readLines(id: string): Promise<Loaded<ReadLine>> {
  return loadRows<ReadLine>((await supabaseServer()).from("upload_fields").select("id,field,label,grp,value,fixed_value,decision").eq("upload_id", id)
    .in("decision", ["pending", "confirmed", "fixed"]).neq("grp", "document").order("seq").limit(500));
}
