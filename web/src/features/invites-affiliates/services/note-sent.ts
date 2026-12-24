import { track } from "@features/admin-support";
import { markSent } from "../actions/mark-sent";

/** Saves how an invite went out, and counts it in the member funnel. */
export async function noteSent(id: string | undefined, how: Parameters<typeof markSent>[1]): Promise<void> {
  track("invite_sent", { action: how });
  if (id) await markSent(id, how);
}
