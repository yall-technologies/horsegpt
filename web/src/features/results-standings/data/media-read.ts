import "server-only";
import { getMe, supabaseServer } from "@core/supabase/server";
import { supabaseService } from "@core/supabase/service";
import { BUCKET } from "@features/uploads-documents/server";
import { LIST, TIME } from "../config/limits";
import type { Split } from "../domain/splits";

// W42 (RS-43): video, replay links and splits on one run. Row security on run_media decides which rows the viewer
// sees (the poster's own Who sees it); only for those rows does the server sign the video file, and only when the
// file belongs to the member who attached it.
export type Media = { id: string; kind: "video" | "replay_link" | "splits"; upload_id: string | null; url: string | null;
  splits: Split[] | null; member_id: string; audience: string; created_at: string; watch?: string | null };

export async function runMedia(kind: string, ref: string): Promise<{ ok: boolean; rows: Media[] }> {
  const sb = await supabaseServer();
  const { data, error } = await sb.from("run_media" as never).select("id,kind,upload_id,url,splits,member_id,audience,created_at")
    .eq("run_kind", kind).eq("run_ref", ref).order("created_at").limit(LIST.runMedia);
  if (error) return { ok: false, rows: [] };
  const rows = (data ?? []) as Media[];
  const vids = rows.filter((r) => r.kind === "video" && r.upload_id);
  const svc = vids.length ? supabaseService() : null;
  if (!svc) return { ok: true, rows };
  const { data: ups } = await svc.from("uploads").select("id,owner_id,file_path,mime_type").in("id", vids.map((v) => v.upload_id!));
  const files = new Map(((ups ?? []) as { id: string; owner_id: string; file_path: string; mime_type: string | null }[])
    .filter((u) => /^video\//.test(u.mime_type ?? "")).map((u) => [u.id, u]));
  const ok = vids.filter((v) => files.get(v.upload_id!)?.owner_id === v.member_id);
  const { data: signed } = ok.length
    ? await svc.storage.from(BUCKET).createSignedUrls(ok.map((v) => files.get(v.upload_id!)!.file_path), TIME.videoLinkSeconds)
    : { data: [] };
  const byPath = new Map((signed ?? []).map((s) => [s.path, s.signedUrl]));
  return { ok: true, rows: rows.map((r) => (r.kind === "video" ? { ...r, watch: byPath.get(files.get(r.upload_id ?? "")?.file_path ?? "") ?? null } : r)) };
}

/** The member's own video uploads, newest first, to attach one to a run. */
export async function myVideos(): Promise<{ id: string; title: string }[]> {
  const me = await getMe();
  if (!me) return [];
  const sb = await supabaseServer();
  const { data } = await sb.from("uploads").select("id,title,file_name").eq("owner_id", me.userId).like("mime_type", "video/%")
    .is("undone_at", null).order("created_at", { ascending: false }).limit(LIST.myVideos);
  return ((data ?? []) as { id: string; title: string | null; file_name: string }[]).map((x) => ({ id: x.id, title: x.title ?? x.file_name }));
}
