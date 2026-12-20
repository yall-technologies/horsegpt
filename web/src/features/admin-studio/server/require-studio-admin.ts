import "server-only";
import { notFound } from "next/navigation";
import { getMe } from "@core/supabase/server";

export async function requireStudioAdmin() {
  const me = await getMe();
  if (!me?.isAdmin) notFound();
  return me;
}

export async function isStudioAdminNow() {
  const me = await getMe();
  return Boolean(me?.isAdmin);
}
