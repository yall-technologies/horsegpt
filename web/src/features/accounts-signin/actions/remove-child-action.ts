"use server";
import { supabaseServer } from "@core/supabase/server";
import type { CareState } from "../domain/account-care";
import { runCare } from "../services/run-care";

/** A parent takes a child rider off: the rider page is deleted and every yes the parent gave is taken back. */
export async function removeChildAction(_: CareState, f: FormData): Promise<CareState> {
  return runCare((await supabaseServer()).rpc("guardian_remove_child", { p_child: String(f.get("child") ?? "") }),
    "/parent/kids", "Taken off.", () => "That didn't work. Try again.");
}
