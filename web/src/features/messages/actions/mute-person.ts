"use server";
import { setMute } from "@/lib/data/social";
import { isUuid } from "@/lib/social-core";
import type { Result } from "../domain/types";

/** Everything this person writes folds away for me, in every group. They aren't told. */
export async function mutePerson(member: string, on: boolean): Promise<Result> {
  const saved = isUuid(member) && (await setMute("member", member, on)).ok;
  return saved ? { ok: true, data: null } : { ok: false, error: "That didn't save. Try again." };
}
