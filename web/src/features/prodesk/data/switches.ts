import "server-only";
import { cache } from "react";
import { readLiveFlag } from "@core/policy/live-flag";

/** Which parts of ProDesk are on right now. */
export const proSwitches = cache(async () => {
  const [sendToOwner, drugLog, aiNotes] = await Promise.all([readLiveFlag("records_to_owner"), readLiveFlag("drug_log"), readLiveFlag("pro_ai_notes")]);
  return { sendToOwner, drugLog, aiNotes };
});
