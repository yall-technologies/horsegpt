import "server-only";
import { liveText } from "@core/policy/live";
import { choicesIn, type Choice } from "../domain/choices";

/** What Admin lets a member log as lost, and why. */
export async function lossChoices(): Promise<{ kinds: Choice[]; causes: Choice[] }> {
  const [kinds, causes] = await Promise.all([liveText("farmfund_loss_kinds"), liveText("farmfund_loss_causes")]);
  return { kinds: choicesIn(kinds), causes: choicesIn(causes) };
}
