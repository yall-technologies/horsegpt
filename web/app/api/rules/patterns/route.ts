import { NextResponse } from "next/server";
import { getMe, supabaseServer } from "@core/supabase/server";
import { newUploadId } from "@features/uploads-documents/server";
import { storeFile } from "@features/uploads-documents/server";

const MAX_BYTES = 20 * 1024 * 1024;
const OK_TYPES = /^(image\/(jpeg|png|webp|heic|heif)|application\/pdf)$/;

// POST (form) from /rules/patterns: save a pattern (photo/PDF in the member's private records folder, or a link)
// or remove one. Redirects back to the page with a status. A route (not a server action) so photos over 1 MB fit.
export async function POST(req: Request) {
  const back = (q: string) => NextResponse.redirect(new URL(`/rules/patterns?${q}#mine-h`, req.url), 303);
  const me = await getMe();
  if (!me) return NextResponse.redirect(new URL("/sign-in?next=/rules/patterns", req.url), 303);
  const form = await req.formData().catch(() => null);
  if (!form) return back("err=save");
  const sb = await supabaseServer();

  if (form.get("action") === "delete") {
    const id = String(form.get("id") ?? "");
    if (!/^[0-9a-f-]{36}$/i.test(id)) return back("err=save");
    const { data } = await sb.from("saved_patterns").select("file_path").eq("id", id).maybeSingle();
    const { error } = await sb.from("saved_patterns").delete().eq("id", id);
    if (error) return back("err=save");
    if (data?.file_path) await sb.storage.from("records").remove([data.file_path]);
    return back("removed=1");
  }

  const title = String(form.get("title") ?? "").trim();
  const discipline = String(form.get("discipline") ?? "").trim().slice(0, 60) || null;
  const link = String(form.get("link") ?? "").trim() || null;
  const note = String(form.get("note") ?? "").trim().slice(0, 1000) || null;
  const file = form.get("file");
  const hasFile = file instanceof File && file.size > 0;
  if (title.length < 2 || title.length > 120) return back("err=title");
  if (!hasFile && !link) return back("err=need");
  if (link && (!/^https?:\/\/[^\s]+$/.test(link) || link.length > 500)) return back("err=link");

  let file_path: string | null = null;
  let file_name: string | null = null;
  if (hasFile) {
    if (!OK_TYPES.test(file.type) && !/\.(jpe?g|png|webp|heic|heif|pdf)$/i.test(file.name)) return back("err=type");
    if (file.size > MAX_BYTES) return back("err=big");
    const stored = await storeFile(me.userId, newUploadId(), 0, file);
    if (!stored.ok) return back("err=store");
    file_path = stored.data.path ?? null;
    if (!file_path) return back("err=store");
    file_name = file.name.slice(0, 200);
  }
  const { error } = await sb.from("saved_patterns").insert({ title, discipline, link_url: link, file_path, file_name, note });
  if (error) {
    if (file_path) await sb.storage.from("records").remove([file_path]);
    return back("err=save");
  }
  return back("saved=1");
}
