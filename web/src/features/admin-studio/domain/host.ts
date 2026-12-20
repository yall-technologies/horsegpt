import { ADMIN_HOST } from "@core/hosts";
import { requestHost } from "@core/supabase/cookie-options";

export function studioHost(hostHeader: string | null | undefined): boolean {
  return requestHost(hostHeader) === ADMIN_HOST;
}
