import "server-only";
import { call } from "./call";

// Make an album, add a chat's photo or video to it, or take one out (horsegpt.dm_album_create, dm_album_add,
// dm_album_remove).
export function albumTool(tool: "create" | "add" | "remove", input: { thread?: string; name?: string; album?: string; message?: string; path?: string }) {
  if (tool === "create") return call<string>("dm_album_create", { p_thread: input.thread, p_name: input.name ?? "" });
  if (tool === "add") return call<null>("dm_album_add", { p_album: input.album, p_message: input.message, p_path: input.path });
  return call<null>("dm_album_remove", { p_album: input.album, p_path: input.path });
}
