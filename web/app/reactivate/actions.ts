"use server";
import { redirect } from "next/navigation";
import { reactivateMyAccount } from "@/lib/data/parent";

export type ReState = { error?: string };
export async function reactivateAction(_: ReState): Promise<ReState> {
  const r = await reactivateMyAccount();
  if (!r.ok) return { error: r.error };
  redirect("/");
}
