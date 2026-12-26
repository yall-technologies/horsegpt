import "server-only";
import { ImageResponse } from "next/og";
import { param } from "@/components/results/format";
import { ResultPicture } from "../components/result-picture";
import { recordPicture, runPicture } from "../data/picture-facts";
import { PICTURE } from "../domain/picture";

const NOT_FOUND = 404;
const NO_ANSWER = 502;

/** A run's, horse's, rider's or show's share picture. The route checks who is asking. Nothing on it comes from the address. */
export async function pictureGet(at: string[]): Promise<Response> {
  const [what = "", src = "", ref = ""] = at;
  const facts = what === "run" ? await runPicture(src) : await recordPicture(what, src, param(ref));
  if (!facts) return new Response("There is no such result.", { status: NOT_FOUND });
  if (facts === "error") return new Response("The results didn't load. Try again.", { status: NO_ANSWER });
  return new ImageResponse(<ResultPicture facts={facts} />, { ...PICTURE, headers: { "cache-control": "private, max-age=300" } });
}
