import "server-only";
import { OFF, gone, page } from "../domain/link-answer";
import { messagePage, readNote, type VisitorNote } from "../domain/link-page";
import { askDoor } from "./ask-door";
import { doorOf } from "./link-door";
import { showReport } from "./show-report";

/** The report again with what was typed, only while the link still works. */
async function again(token: string, problem: string, note: VisitorNote): Promise<Response> {
  const at = await askDoor(token);
  return at instanceof Response ? at : showReport(at.svc, at.path, at.door, problem, note);
}

/** Takes a note from whoever the link was sent to. The database checks the link again before it keeps one. */
export async function noteThroughLink(req: Request, token: string): Promise<Response> {
  const { svc, path } = doorOf(token);
  if (!svc) return gone("Share links aren't switched on yet.", OFF);
  if (!path) return gone("This link has ended or isn't right.");
  const { note, ok } = readNote(await req.formData());
  if (!ok) return again(token, "Fill in your name and the note.", note);
  const { data, error } = await svc.rpc("health_share_note", { p_path: path, p_name: note.name, p_clinic: note.clinic, p_body: note.body });
  if (error) { console.error("health_share_note", error.message); return again(token, "It didn't send. Try again.", note); }
  return data === true ? page(messagePage("Your note was sent", "You can close this page.")) : gone("This link doesn't take notes any more.");
}
