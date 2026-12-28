import "server-only";
import { readLiveFlag } from "@core/policy/live-flag";

/** Whether websites are open to visitors right now. */
export const sitesOpen = () => readLiveFlag("public_sites");
/** Whether an owner can read in an old web page, and whether a website can have its own address. */
export const importOpen = () => readLiveFlag("site_import");
export const domainsOpen = () => readLiveFlag("site_domains");
