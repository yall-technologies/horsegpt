"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db, savedError } from "@core/data/db";
import { NO_SIGNAL, str, uuidOrNull, type FormResult } from "../data/action-shared";
import { rideSwitchOn } from "../data/load-rules";
import { joinProblem } from "../domain/challenges";

/** Join, leave, or remove one of my own challenges. The button says which in "do". */
export async function challengeChangeAction(_: FormResult, f: FormData): Promise<FormResult> {
  const result = await change(f);
  // The removed challenge's own page no longer exists, so go back to the list.
  if (result?.ok && f.get("do") === "remove" && f.get("leavePage") === "1") redirect("/ride/challenges");
  return result;
}

async function change(f: FormData): Promise<FormResult> {
  try {
    if (!(await rideSwitchOn("challenges"))) return { ok: false, message: "Challenges are switched off right now." };
    const { sb, userId } = await db();
    if (!userId) return { ok: false, message: "Sign in again." };
    const id = uuidOrNull(str(f, "id"));
    const what = str(f, "do");
    if (!id) return { ok: false, message: "Reload and try again." };
    if (what === "join") {
      const { error } = await sb.rpc("ride_challenge_join", { p_challenge: id });
      if (error) return { ok: false, message: joinProblem(error.message) };
    } else if (what === "leave") {
      const { error } = await sb.from("ride_challenge_people").delete().eq("challenge_id", id).eq("user_id", userId);
      if (error) return { ok: false, message: savedError(error, "leave challenge").error };
    } else if (what === "remove") {
      const { data, error } = await sb.from("ride_challenges").delete().eq("id", id).eq("user_id", userId).select("id");
      if (error) return { ok: false, message: savedError(error, "remove challenge").error };
      if (!data?.length) return { ok: false, message: "That challenge isn't yours to remove." };
    } else return { ok: false, message: "Reload and try again." };
    revalidatePath("/ride/challenges");
    revalidatePath("/ride/challenges/[id]", "page");
    return { ok: true, message: what === "join" ? "You're in." : what === "leave" ? "You left the challenge." : "Challenge removed." };
  } catch {
    return { ok: false, message: NO_SIGNAL };
  }
}
