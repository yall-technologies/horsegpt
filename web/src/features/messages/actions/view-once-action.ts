"use server";
import { isUuid } from "../domain/is-uuid";
import { protectTool } from "../services/protect-tool";
import { attachmentLinks } from "../services/attachment-links";

// Opens a View once photo or video one time (horsegpt.dm_view_once_open records it), giving short-lived links only
// for this look. A second open is refused by the database.
export async function viewOnceAction(message: string): Promise<{ pieces?: { kind: string; url: string }[]; error?: string }> {
  if (!isUuid(message)) return { error: "Reload the page and try again." };
  const r = await protectTool("view_once_open", { message });
  if (!r.ok) return { error: r.error };
  const got = Array.isArray(r.data) ? r.data : [];
  const links = await attachmentLinks(got.map((p) => p.path));
  return { pieces: got.flatMap((p) => { const url = links.get(p.path); return url ? [{ kind: p.kind, url }] : []; }) };
}
