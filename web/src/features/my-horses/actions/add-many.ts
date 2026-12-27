"use server";
import { revalidatePath } from "next/cache";
import { getTz } from "@core/config/tz";
import { limitIn } from "@core/policy";
import { getMe, supabaseServer } from "@core/supabase/server";
import { todayIn } from "@/lib/care-dates";
import { readMany } from "../domain/many-horses";
import { findRules } from "../services/find-rules";
import { ownedNames } from "../services/owned-names";

export type ManyState = { ok: boolean; message: string; problems: { line: number; text: string; problem: string }[]; typed: string } | null;

/** Adds a whole list of horses, or none of them: a line with a problem stops the save so nothing is half added. */
export async function addMany(_: ManyState, form: FormData): Promise<ManyState> {
  const typed = String(form.get("horses") ?? "");
  const no = (message: string, problems: NonNullable<ManyState>["problems"] = []): ManyState => ({ ok: false, message, problems, typed });
  const me = await getMe();
  if (!me) return no("Sign in again.");
  const [rules, owned, tz] = await Promise.all([findRules(), ownedNames(me.userId), getTz()]);
  const lines = readMany(typed, todayIn(tz), owned);
  if (!lines.length) return no("Type at least one horse.");
  if (lines.length > rules.bulkMax) return no(`That's ${lines.length} horses. You can add ${rules.bulkMax} at a time.`);
  const problems = lines.flatMap(({ line, text, problem }) => (problem ? [{ line, text, problem }] : []));
  if (problems.length) return no("Nothing is saved yet. Fix these lines, then add them again.", problems);
  const { error } = await (await supabaseServer()).from("animals").insert(lines.flatMap((l) => l.values ?? []));
  if (error?.message.includes("HG_RATE_LIMIT")) return no(`Nothing was saved. You can add ${limitIn(error.message) ?? "only so many"} horses a day.`);
  if (error) return no("Nothing was saved. Check your signal and try again.");
  revalidatePath("/horses", "layout");
  return { ok: true, message: `${lines.length} ${lines.length === 1 ? "horse" : "horses"} added.`, problems: [], typed: "" };
}
