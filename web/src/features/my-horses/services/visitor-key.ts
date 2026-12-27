import "server-only";
import { headers } from "next/headers";
import { LIST } from "../config/limits";

/** The address this request came from, for counting one visitor's notes. The database keeps only a scrambled form of it. */
export async function visitorKey(): Promise<string> {
  const first = (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim();
  return (first || "unknown").slice(0, LIST.visitorChars);
}
