import { supabaseBrowser } from "@core/supabase/client";

const SENT_BEFORE = /exists|duplicate/i;
/** Going up twice is fine: the first one counts. */
export const sentBefore = (message: string) => SENT_BEFORE.test(message);

/** The folder a post's files belong in: the page's, the group's for a post without a name, else my own. The database holds the same rule. */
export async function postHome({ page, group }: { page?: string; group?: string }): Promise<string> {
  if (page) return `page/${page}`;
  if (group) return `group/${group}`;
  const { data } = await supabaseBrowser().auth.getUser();
  if (!data.user) throw new Error("Sign in again to post.");
  return data.user.id;
}

/** Puts a file that went up before under another folder, when a draft changed who it is from. Answers with its place. */
export async function rehome(bucket: string, path: string, home: string, post: string): Promise<string> {
  if (path.startsWith(`${home}/`)) return path;
  const to = `${home}/${post}/${path.split("/").pop()}`;
  const { error } = await supabaseBrowser().storage.from(bucket).copy(path, to);
  if (error && !sentBefore(error.message)) throw new Error("A photo or file from the draft couldn't be moved. Check your signal and tap again.");
  return to;
}
