import "server-only";
import { headers } from "next/headers";
import { MEMBER_HOSTS } from "@core/hosts";
import { requestHost } from "@core/supabase/cookie-options";
import { readLiveFlag } from "@core/policy/live-flag";

export const SITE = "https://horsegpt.com";

/** True only on the member site, and only once an admin has let search engines in. */
export async function searchIsOpen() {
  return MEMBER_HOSTS.has(requestHost((await headers()).get("host"))) && readLiveFlag("seo_indexing_enabled");
}
