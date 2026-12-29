"use server";
import { getMe, supabaseServer } from "@core/supabase/server";
import { HELPERS_PATH, type CareState } from "../domain/account-care";
import { runCare } from "../services/run-care";

/** Ends it from either side: taking a helper off, or no longer helping somebody. */
export async function removeHelper(_: CareState, f: FormData): Promise<CareState> {
  const me = await getMe();
  if (!me) return { error: "Sign in again, then try once more." };
  const person = String(f.get("person") ?? "");
  const helpsMe = f.get("helps_me") === "yes";
  const sb = await supabaseServer();
  return runCare(sb.from("delegates").delete().match(helpsMe ? { owner_id: me.userId, delegate_id: person } : { owner_id: person, delegate_id: me.userId }),
    HELPERS_PATH, helpsMe ? "They can't change your pages any more." : "You're no longer helping them.", () => "That didn't work. Try again.");
}
