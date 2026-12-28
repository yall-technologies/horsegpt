"use server";
import { dropFollow } from "../data/follows";
import { after } from "../services/after";
import { id, LOST, say, type FormResult } from "../domain/form";

export async function dropFollowAction(_: FormResult, f: FormData): Promise<FormResult> {
  const follow = id(f, "id");
  return follow ? after(await dropFollow(follow), "Removed.", "/events/alerts") : say(false, LOST);
}
