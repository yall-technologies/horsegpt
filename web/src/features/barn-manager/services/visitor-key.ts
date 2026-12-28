import "server-only";
import { headers } from "next/headers";

const LETTERS = 64;

/** The address a TV asks from, so one connection can't take every code. The database keeps a scrambled form, and only while the code waits. */
export async function visitorKey(): Promise<string> {
  const first = (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim();
  return (first || "unknown").slice(0, LETTERS);
}
