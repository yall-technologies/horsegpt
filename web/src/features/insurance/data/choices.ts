import "server-only";
import { liveText } from "@core/policy/live";
import { choicesIn, type Choice } from "../domain/policy";

/** The kinds of policy and the extra cover lines Admin offers. */
export async function coverChoices(): Promise<{ kinds: Choice[]; covers: Choice[] }> {
  const [kinds, covers] = await Promise.all([liveText("insurance_kinds"), liveText("insurance_covers")]);
  return { kinds: choicesIn(kinds), covers: choicesIn(covers) };
}
