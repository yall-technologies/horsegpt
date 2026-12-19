import "server-only";
import { call } from "./call";

// A chat's albums, newest first, with how many pieces and the first one as cover (horsegpt.dm_albums_for).
export type Album = { id: string; name: string; items: number; cover: string | null; mine: boolean };

export async function listAlbums(thread: string): Promise<Album[]> {
  const r = await call<Album[]>("dm_albums_for", { p_thread: thread });
  return r.ok ? r.data.map((a) => ({ id: a.id, name: a.name, items: a.items, cover: a.cover, mine: a.mine })) : [];
}
