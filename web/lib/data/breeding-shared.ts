import "server-only";
import { cache } from "react";
import { supabaseServer } from "@core/supabase/server";

export const me = cache(async () => {
  const sb = await supabaseServer();
  const { data } = await sb.auth.getUser().catch(() => ({ data: { user: null } }));
  return { sb, userId: data.user?.id ?? null };
});

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = (s: unknown): s is string => typeof s === "string" && UUID.test(s);
