"use server";
import { revalidatePath } from "next/cache";
import { limitIn } from "@core/policy/limit-in";
import { supabaseServer } from "@core/supabase/server";

export type AskState = { ok: boolean; message: string } | null;

/** A seller aged 13 to 17 asks their linked parent to set up card payments. */
export async function askParentToSell(): Promise<AskState> {
  const { error } = await (await supabaseServer()).rpc("seller_signup_ask");
  if (!error) { revalidatePath("/pay/seller"); return { ok: true, message: "We told your parent or guardian." }; }
  if (error.message.includes("HG_NEEDS_PARENT")) return { ok: false, message: "Link a parent or guardian to your account first." };
  if (error.message.includes("HG_TOO_SOON")) return { ok: false, message: "You already asked. You can ask again later." };
  if (error.message.includes("HG_OFF")) return { ok: false, message: "Card payments for sellers aren't open yet." };
  return { ok: false, message: "That didn't work. Try again in a minute." };
}
