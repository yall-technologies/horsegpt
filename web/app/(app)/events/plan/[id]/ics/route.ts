import { NextResponse } from "next/server";
import { getMe } from "@core/supabase/server";
import { getPlan } from "@/lib/data/events";
import { planIcs } from "@/lib/events-core";

// A show-day plan as a calendar file: one reminder per step, for any phone or computer calendar.
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await getMe())) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const { id } = await params;
  const p = await getPlan(id);
  if (!p) return new NextResponse("Not found", { status: 404 });
  const body = planIcs({ id: p.id, title: p.event_name ?? "Show day", venue: p.venue, steps: p.steps });
  return new NextResponse(body, {
    headers: { "Content-Type": "text/calendar; charset=utf-8", "Content-Disposition": `attachment; filename="show-day-plan.ics"`, "Cache-Control": "private, no-store" },
  });
}
