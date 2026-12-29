import "server-only";
import { plainPath } from "@core/supabase/plain-path";
import { HEAD, gone } from "../domain/link-answer";
import { askDoor } from "./ask-door";
import { showReport } from "./show-report";

const FILE_SECONDS = 60;

/** What a visitor sees behind a link: the report, or one of its photos and papers. Each visit is counted. */
export async function openLink(req: Request, token: string): Promise<Response> {
  const asked = new URL(req.url).searchParams.get("file");
  const at = await askDoor(token, asked == null ? null : Number(asked) || 0);
  if (at instanceof Response) return at;
  if (asked == null) return showReport(at.svc, at.path, at.door);
  const file = at.door.files?.[Number(asked)];
  const signed = file && plainPath(file) ? await at.svc.storage.from("records").createSignedUrl(file, FILE_SECONDS) : null;
  if (!signed?.data) return gone("That photo or paper isn't here any more.");
  return new Response(null, { status: 302, headers: { ...HEAD, location: signed.data.signedUrl } });
}
