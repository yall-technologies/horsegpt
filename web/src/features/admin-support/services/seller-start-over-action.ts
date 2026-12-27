"use server";
import { revalidatePath } from "next/cache";
import { startSellerOver } from "@features/plans-billing/server";
import type { FormState } from "../components/reason-form";
import { adminReason } from "./admin-reason";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Staff let a seller whose Stripe account was closed sign up again, with a logged reason. */
export async function sellerStartOverAction(_: FormState, f: FormData): Promise<FormState> {
  const r = await adminReason(f);
  if ("error" in r) return r;
  const user = String(f.get("user_id") ?? "");
  if (!UUID.test(user)) return { error: "Reload the page and try again." };
  const problem = await startSellerOver(user, r.reason);
  if (problem) return { error: problem };
  revalidatePath("/admin/members", "layout");
  return { done: "Saved and logged. We told them they can sign up with Stripe again." };
}
