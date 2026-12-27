"use server";
import { id, LOST, say, type FormResult } from "@core/forms/read";
import { after, change } from "../data/call";

export async function sendStatement(_: FormResult, f: FormData): Promise<FormResult> {
  const account = id(f, "account");
  return account ? after(await change("store_statement_make", { p_account: account }), "Statement made. You'll find it below and in Money.") : say(false, LOST);
}
