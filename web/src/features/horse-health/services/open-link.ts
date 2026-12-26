import "server-only";
import { HEAD, OFF, gone, type Door } from "../domain/link-answer";
import { doorOf } from "./link-door";
import { showReport } from "./show-report";

const FILE_SECONDS = 60;

/** What a visitor sees behind a link: the report, or one of its photos and papers. Each visit is counted. */
export async function openLink(req: Request, token: string): Promise<Response> {
  const { svc, path } = doorOf(token);
  if (!svc) return gone("Share links aren't switched on yet.", OFF);
  if (!path) return gone("This link has ended or isn't right.");
  const asked = new URL(req.url).searchParams.get("file");
  const { data, error } = await svc.rpc("health_share_open", { p_path: path, p_file: asked == null ? null : Number(asked) || 0 });
  if (error) { console.error("health_share_open", error.message); return gone("This link can't be opened right now.", OFF); }
  const door = data as Door;
  if (door.known && !door.open) return gone("This link was taken back or has ended.");
  if (asked == null) return showReport(svc, path, door);
  const file = door.files?.[Number(asked)];
  const signed = file ? await svc.storage.from("records").createSignedUrl(file, FILE_SECONDS) : null;
  if (!signed?.data) return gone("That photo or paper isn't here any more.");
  return new Response(null, { status: 302, headers: { ...HEAD, location: signed.data.signedUrl } });
}
