import { NextResponse } from "next/server";
import { z } from "zod";
import { getMe } from "@core/supabase/server";
import { confirmResults } from "@/lib/data/results";

const Body = z.object({ resultId: z.string().min(1).max(200), answer: z.enum(["yes", "no"]) });

// The member answers "Was she riding this horse?" for a result that has no horse name. Yes ties it to the record.
export async function recordResultsPost(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const me = await getMe();
  if (!me) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const { id } = await params;
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success || !/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: "Try again." }, { status: 400 });
  if (parsed.data.answer === "no") return NextResponse.json({ ok: true });
  const r = await confirmResults(id, [parsed.data.resultId]);
  return r.ok ? NextResponse.json({ ok: true }) : NextResponse.json({ error: r.error }, { status: r.missing ? 503 : 502 });
}
