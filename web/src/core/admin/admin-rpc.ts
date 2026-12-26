import "server-only";
import { getMe, supabaseServer } from "@core/supabase/server";

type Server = Awaited<ReturnType<typeof supabaseServer>>;
type Answer = PromiseLike<{ data: unknown; error: { code?: string; message: string } | null }>;

/** One admin change through a database function: admin only, and every failure answered in plain words.
 *  `words` maps the database's HG_ codes to sentences. The database checks everything again. */
export async function adminRpc(f: FormData, call: (sb: Server, reason: string) => Answer, words: Record<string, string> = {}) {
  if (!(await getMe())?.isAdmin) return { error: "Only an admin can do that. Sign in again." };
  const { data, error } = await call(await supabaseServer(), String(f.get("reason") ?? "").trim());
  if (!error) return { data };
  if (error.message.includes("HG_REASON")) return { error: "Write a few more words for the reason." };
  const known = Object.entries(words).find(([code]) => error.message.includes(code) || error.code === code);
  return { error: known ? known[1] : "It didn't save. Try again." };
}
