import { foalDeviceCall } from "@features/breeding-stallions/server";

// A mare's foaling alarm or camera opens this address. No account: the long code in it is the only key.
// The answer is the same for any code, so nobody can test which codes are real.
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const CODE = /^[A-Za-z0-9_-]{20,40}$/;
const ok = () => new Response("ok", { headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store", "x-robots-tag": "noindex" } });

async function called(request: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (CODE.test(token)) await foalDeviceCall(token, new URL(request.url).searchParams.get("alive") !== "1");
  return ok();
}
export const GET = called;
export const POST = called;
// A link checker that only asks for headers must not ring her alarm.
export const HEAD = () => ok();
