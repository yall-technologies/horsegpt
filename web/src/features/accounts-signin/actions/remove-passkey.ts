"use server";
import { revalidatePath } from "next/cache";
import { getMe } from "@core/supabase/server";
import type { PasskeyResult } from "../domain/passkey-types";
import { mayChangeDevices, passkeyDb } from "../server/passkey-store";

/** Takes one of your own devices off, after a fresh Face ID check. */
export async function removePasskey(id: string): Promise<PasskeyResult> {
  const me = await getMe();
  const sb = passkeyDb();
  if (!me || !sb) return { ok: false, message: "Sign in again first." };
  if (!(await mayChangeDevices(me.userId))) return { ok: false, message: "Check Face ID first." };
  const { error } = await sb.from("user_passkeys").delete().eq("id", id).eq("user_id", me.userId);
  if (error) return { ok: false, message: "That didn't save. Try again." };
  revalidatePath("/settings");
  return { ok: true };
}
