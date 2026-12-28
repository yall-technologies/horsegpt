import { oneBreak, type Block } from "./site.ts";

/** The text parts of the form, in the order they stand on the screen. Parts left wholly empty are dropped. */
export function readBlocks(f: FormData): Block[] {
  const bodies = f.getAll("block_body").map((v) => oneBreak(String(v)));
  return f.getAll("block_title").map((v, i) => ({ title: String(v).trim(), body: bodies[i] ?? "" })).filter((b) => b.title || b.body);
}
