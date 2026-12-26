import "server-only";
import { OFF, gone, type Door } from "../domain/link-answer";
import { doorOf } from "./link-door";

/** Asks the database whether a link still works, and counts the visit. Every way into a shared report goes through here; a closed link gets its answer straight back. */
export async function askDoor(token: string, file: number | null = null) {
  const { svc, path } = doorOf(token);
  if (!svc) return gone("Share links aren't switched on yet.", OFF);
  if (!path) return gone("This link has ended or isn't right.");
  const { data, error } = await svc.rpc("health_share_open", { p_path: path, p_file: file });
  if (error) { console.error("health_share_open", error.message); return gone("This link can't be opened right now.", OFF); }
  const door = data as Door;
  return door.known && !door.open ? gone("This link was taken back or has ended.") : { svc, path, door };
}
