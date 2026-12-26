"use server";
import { blocksSchema, headSchema, type Block, type MadeHead } from "../domain/blocks";
import { appCall, type AppCallResult } from "../services/app-call";

export async function saveMadeApp(id: string | null, head: MadeHead, blocks: Block[], what: string): Promise<AppCallResult<string>> {
  const h = headSchema.safeParse(head), b = blocksSchema.safeParse(blocks);
  if (!h.success || !b.success) return { ok: false, error: "Something in the app isn't finished. Check the marked boxes." };
  return appCall<string>("mini_app_save", { p_app: id, p_head: h.data, p_blocks: b.data, p_what: what.trim() || null });
}
