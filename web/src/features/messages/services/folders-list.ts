import "server-only";
import { call } from "./call";

// My inbox folders with how many chats each holds (horsegpt.dm_folders_list). Empty when folders are off.
export type Folder = { id: string; name: string; keyword: string | null; chats: number };

export async function foldersList(): Promise<Folder[]> {
  const r = await call<Folder[]>("dm_folders_list", {});
  return r.ok ? r.data : [];
}
