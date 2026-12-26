import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { LINK_MINUTES, SECONDS_A_MINUTE } from "../config/ui";
import type { ChatFile } from "../domain/types";

const CHAT_BUCKET = "dm-media";

/** Gives every file in these messages a link that works for a while. A file the member may not open gets none. */
export async function signFiles<T extends { attachments: ChatFile[] }>(list: T[]): Promise<T[]> {
  const paths = list.flatMap((m) => m.attachments.map((a) => a.path));
  if (!paths.length) return list;
  const { data } = await (await supabaseServer()).storage.from(CHAT_BUCKET).createSignedUrls(paths, LINK_MINUTES * SECONDS_A_MINUTE);
  const link = new Map((data ?? []).map((d) => [d.path, d.signedUrl]));
  return list.map((m) => ({ ...m, attachments: m.attachments.map((a) => ({ ...a, url: link.get(a.path) ?? null })) }));
}
