import "server-only";
import { NextResponse } from "next/server";
import { getMe, type Me } from "./server";
import { ServiceDownError } from "./session-check";
import { adminStatus, memberStatus } from "./api-guard-core";

export { adminStatus, memberStatus } from "./api-guard-core";

// Shared API door: 401 when nobody is signed in, 403 when the member is not an admin.
// Route handlers call these instead of trusting the site-wide page redirect in proxy.ts.

export const SIGN_IN_FIRST = "Sign in first.";
export const ADMIN_ONLY = "Not allowed";

/** getMe for a route: a database that isn't answering is a 503, never "sign in first". */
async function whoAsks(): Promise<{ me: Me | null; down: NextResponse | null }> {
  try {
    return { me: await getMe(), down: null };
  } catch (e) {
    if (!(e instanceof ServiceDownError)) throw e;
    return { me: null, down: NextResponse.json({ error: "HorseGPT is having trouble. Try again in a minute." }, { status: 503 }) };
  }
}

export function memberDenied(me: Me | null): NextResponse | null {
  return memberStatus(Boolean(me)) ? NextResponse.json({ error: SIGN_IN_FIRST }, { status: 401 }) : null;
}

export function adminDenied(me: Me | null): NextResponse | null {
  const status = adminStatus(Boolean(me), Boolean(me?.isAdmin));
  if (status === 401) return NextResponse.json({ error: SIGN_IN_FIRST }, { status: 401 });
  if (status === 403) return NextResponse.json({ error: ADMIN_ONLY }, { status: 403 });
  return null;
}

export async function requireApiMember(): Promise<{ me: Me; denied: null } | { me: null; denied: NextResponse }> {
  const { me, down } = await whoAsks();
  const denied = down ?? memberDenied(me);
  if (denied || !me) return { me: null, denied: denied ?? NextResponse.json({ error: SIGN_IN_FIRST }, { status: 401 }) };
  return { me, denied: null };
}

export async function requireApiAdmin(): Promise<{ me: Me; denied: null } | { me: null; denied: NextResponse }> {
  const { me, down } = await whoAsks();
  const denied = down ?? adminDenied(me);
  if (denied || !me) return { me: null, denied: denied ?? NextResponse.json({ error: SIGN_IN_FIRST }, { status: 401 }) };
  return { me, denied: null };
}

export function textDenied(status: 401 | 403, message: string): Response {
  return new Response(message, { status, headers: { "cache-control": "private, no-store" } });
}
