import "server-only";
import { OFF, gone, page } from "../domain/link-answer";
import { messagePage, readNote } from "../domain/link-page";
import { doorOf } from "./link-door";
import { showReport } from "./show-report";

/** Takes a note from whoever the link was sent to. */
export async function noteThroughLink(req: Request, token: string): Promise<Response> {
  const { svc, path } = doorOf(token);
  if (!svc) return gone("Share links aren't switched on yet.", OFF);
  if (!path) return gone("This link has ended or isn't right.");
  const { note, ok } = readNote(await req.formData());
  if (!ok) return showReport(svc, path, { known: true, notes: true }, "Fill in your name and the note.", note);
  const { data, error } = await svc.rpc("health_share_note", { p_path: path, p_name: note.name, p_clinic: note.clinic, p_body: note.body });
  if (error) { console.error("health_share_note", error.message); return showReport(svc, path, { known: true, notes: true }, "It didn't send. Try again.", note); }
  return data === true ? page(messagePage("Your note was sent", "You can close this page.")) : gone("This link doesn't take notes any more.");
}
