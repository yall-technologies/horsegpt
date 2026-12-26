import "server-only";
import { supabaseServer } from "@core/supabase/server";

const MOST_BYTES = 4_000_000;
const PICTURE = /\.(jpe?g|png|webp)$/i;

/** The photo of a paper, carried inside the page itself so it is there with no signal. A PDF or a very big photo is left to its link. */
export async function paperPicture(paths: string[]): Promise<string | null> {
  const path = paths.find((p) => PICTURE.test(p));
  if (!path) return null;
  const sb = await supabaseServer();
  const { data, error } = await sb.storage.from("records").download(path);
  if (error || !data || data.size > MOST_BYTES) return null;
  return `data:${data.type || "image/jpeg"};base64,${Buffer.from(await data.arrayBuffer()).toString("base64")}`;
}
