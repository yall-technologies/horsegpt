"use server";
import { redirect } from "next/navigation";
import { reactivateMyAccount } from "../services/reactivate-my-account";

export type ReState = { error?: string };
export async function reactivateAction(_: ReState): Promise<ReState> {
  const r = await reactivateMyAccount();
  if (!r.ok) return { error: r.error };
  redirect("/");
}
