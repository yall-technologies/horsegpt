import "server-only";
import { readLiveFlag } from "@core/policy/live-flag";

/** Whether websites are open to visitors right now. */
export const sitesOpen = () => readLiveFlag("public_sites");
