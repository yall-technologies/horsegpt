"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getMe } from "@core/supabase/server";
import { adminRpc } from "@/lib/directory-admin";
import { riderPages } from "@/lib/data/same-horse";
import { outcomeKey, readAnswer } from "@/lib/same-horse-core";

const PAGE = "/needs-you";
const text = (f: FormData, k: string) => String(f.get(k) ?? "").trim();

/** Saves one rider's answer. The database checks again that a page this member holds rides the horse. */
export async function answerSameHorse(f: FormData) {
  const said = readAnswer(text(f, "mine"), text(f, "other"), text(f, "answer"));
  const me = await getMe();
  if (!me) redirect(`/sign-in?next=${encodeURIComponent(PAGE)}`);
  let msg = "failed";
  if (said) {
    try {
      const out = await adminRpc<string>("horsegpt_entity_same_answer", {
        p_people: await riderPages(me.userId), p_mine: said.mine, p_other: said.other, p_answer: said.answer, p_actor: me.userId,
      });
      msg = outcomeKey(out);
    } catch (e) {
      console.error("[same-horse] answer:", e instanceof Error ? e.message : e);
    }
  }
  revalidatePath(PAGE);
  redirect(`${PAGE}?msg=${msg}`);
}
