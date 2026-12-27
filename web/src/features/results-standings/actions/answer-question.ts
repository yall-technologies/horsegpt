"use server";
import { revalidatePath } from "next/cache";
import { getMe } from "@core/supabase/server";
import { supabaseService } from "@core/supabase/service";
import { readLiveFlag } from "@core/policy/live-flag";
import type { ActionResult } from "@/components/community/action-form";
import { todayIn } from "@/lib/care-dates";
import { getTz } from "@core/config/tz";
import { SIGN_IN, sorry, text } from "../data/member-forms";

/** One answer a day. The server checks it; the answer itself never travels to the page before that. */
export async function answerQuestion(_: ActionResult, f: FormData): Promise<ActionResult> {
  const me = await getMe();
  const svc = supabaseService();
  if (!me || !svc) return SIGN_IN;
  if (!(await readLiveFlag("results_daily_question"))) return { ok: false, message: "The question of the day is switched off right now." };
  const day = todayIn(await getTz());
  if (text(f, "day") !== day) return { ok: false, message: "That was yesterday's question. Open the page again for today's." };
  const choice = text(f, "choice");
  if (!choice) return { ok: false, message: "Pick a time first." };
  const { data, error } = await svc.rpc("svc_result_guess", { p_user: me.userId, p_day: day, p_choice: Number(choice) });
  if (error) return sorry("daily answer", error);
  revalidatePath("/results/question");
  return { ok: true, message: data ? "Right!" : "Not this time." };
}
