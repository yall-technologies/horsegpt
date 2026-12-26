import "server-only";
import { readSnapshot, snapshotHtml, verifyToken } from "@/lib/care-share";
import { supabaseService } from "@core/supabase/service";
import { filesHtml, messagePage, noteHtml, readNote, type VisitorNote } from "../domain/link-page";

// A shared report for someone without an account (vet, show office, buyer). The link is signed and ends by itself; the file it points to
// is a frozen copy of the sections the owner picked. The database says whether it is still on, counts the visit and takes a note.
const HEAD = { "content-type": "text/html; charset=utf-8", "cache-control": "private, no-store", "x-robots-tag": "noindex, nofollow", "referrer-policy": "no-referrer" };
const NOT_FOUND = 404, OFF = 503, BROKEN = 500, FILE_SECONDS = 60, MS = 1000;
const page = (html: string, status = 200) => new Response(html, { status, headers: HEAD });
const gone = (title: string, status = NOT_FOUND) => page(messagePage(title, "Ask the person who sent it for a new link."), status);
type Door = { known: boolean; open?: boolean; files?: string[]; notes?: boolean };

function doorOf(token: string) {
  const key = process.env.SUPABASE_SECRET_KEY, svc = supabaseService();
  if (!key || !svc) return { svc: null, path: null };
  return { svc, path: verifyToken(decodeURIComponent(token), key, Math.floor(Date.now() / MS))?.path ?? null };
}

async function report(svc: NonNullable<ReturnType<typeof supabaseService>>, path: string, door: Door, problem = "", typed?: VisitorNote) {
  const { data, error } = await svc.storage.from("records").download(path);
  if (error || !data) return gone("This link was taken back by its owner.");
  const snap = readSnapshot(await data.text());
  if (!snap) return gone("This report can't be shown.", BROKEN);
  return page(snapshotHtml(snap, filesHtml((snap.meta.files ?? []).slice(0, door.files?.length ?? 0)) + (door.notes ? noteHtml(problem, typed) : "")));
}

export async function openLink(req: Request, token: string): Promise<Response> {
  const { svc, path } = doorOf(token);
  if (!svc) return gone("Share links aren't switched on yet.", OFF);
  if (!path) return gone("This link has ended or isn't right.");
  const asked = new URL(req.url).searchParams.get("file");
  const { data, error } = await svc.rpc("health_share_open", { p_path: path, p_file: asked == null ? null : Number(asked) || 0 });
  if (error) { console.error("health_share_open", error.message); return gone("This link can't be opened right now.", OFF); }
  const door = data as Door;
  if (door.known && !door.open) return gone("This link was taken back or has ended.");
  if (asked == null) return report(svc, path, door);
  const file = door.files?.[Number(asked)];
  const signed = file ? await svc.storage.from("records").createSignedUrl(file, FILE_SECONDS) : null;
  if (!signed?.data) return gone("That photo or paper isn't here any more.");
  return new Response(null, { status: 302, headers: { ...HEAD, location: signed.data.signedUrl } });
}

export async function noteThroughLink(req: Request, token: string): Promise<Response> {
  const { svc, path } = doorOf(token);
  if (!svc) return gone("Share links aren't switched on yet.", OFF);
  if (!path) return gone("This link has ended or isn't right.");
  const { note, ok } = readNote(await req.formData());
  if (!ok) return report(svc, path, { known: true, notes: true }, "Fill in your name and the note.", note);
  const { data, error } = await svc.rpc("health_share_note", { p_path: path, p_name: note.name, p_clinic: note.clinic, p_body: note.body });
  if (error) { console.error("health_share_note", error.message); return report(svc, path, { known: true, notes: true }, "It didn't send. Try again.", note); }
  return data === true ? page(messagePage("Your note was sent", "You can close this page.")) : gone("This link doesn't take notes any more.");
}
