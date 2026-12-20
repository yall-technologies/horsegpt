import { ADMIN_HOST } from "@core/hosts";
import { requestHost } from "@core/supabase/cookie-options";

export function studioHost(hostHeader: string | null | undefined): boolean {
  const host = requestHost(hostHeader);
  return host === ADMIN_HOST || host === "localhost" || host === "127.0.0.1";
}
