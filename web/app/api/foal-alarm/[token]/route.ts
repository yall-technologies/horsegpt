import { foalDeviceCall } from "@features/breeding-stallions/server";

// A mare's foaling alarm or camera opens this address. No account: the long code in it is the only key.
// Real and unknown codes get the same answer, so nobody can test which are real. Only a call we couldn't save says so.
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const CODE = /^[A-Za-z0-9_-]{20,40}$/;
const NOT_SAVED = 503;
const headers = { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store", "x-robots-tag": "noindex" };
const ok = () => new Response("ok", { headers });

async function called(request: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const heard = !CODE.test(token) || await foalDeviceCall(token, new URL(request.url).searchParams.get("alive") !== "1");
  return heard ? ok() : new Response("not saved, try again", { status: NOT_SAVED, headers });
}
export const GET = called;
export const POST = called;
// A link checker that only asks for headers must not ring her alarm.
export const HEAD = () => ok();
