import "server-only";
import { cache } from "react";
import { readLiveFlag } from "@core/policy/live-flag";

/** Which parts of the contact list are on right now. */
export const crmSwitches = cache(async () => {
  const [bringIn, message, download] = await Promise.all([readLiveFlag("crm_import"), readLiveFlag("crm_broadcasts"), readLiveFlag("social_contact_download")]);
  return { bringIn, message, download };
});
