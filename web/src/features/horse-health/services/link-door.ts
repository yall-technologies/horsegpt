import "server-only";
import { verifyToken } from "@/lib/care-share";
import { plainPath } from "@core/supabase/plain-path";
import { supabaseService } from "@core/supabase/service";

const MS = 1000;

/** Which frozen report a link's token points to. The token is signed and ends by itself. */
export function doorOf(token: string) {
  const key = process.env.SUPABASE_SECRET_KEY, svc = supabaseService();
  if (!key || !svc) return { svc: null, path: null };
  const path = verifyToken(decodeURIComponent(token), key, Math.floor(Date.now() / MS))?.path;
  return { svc, path: path && plainPath(path) ? path : null };
}
