import "server-only";
import { readLiveFlag } from "@core/policy/live-flag";

/** The refusal shown when an admin switched off running failed payment notices again; null while it is on. */
export async function noticeResendOff() {
  return (await readLiveFlag("notice_resend")) ? null : { error: "Running a failed notice again is switched off in Admin." };
}
