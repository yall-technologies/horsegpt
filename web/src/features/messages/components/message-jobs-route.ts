import { NextResponse } from "next/server";
import { runMessageJobs } from "../services/run-message-jobs";

// GET /api/cron/messages, called every minute with  Authorization: Bearer <CRON_SECRET>: sends due scheduled
// messages (each once) and fires due reminders.
export async function messageJobsRoute(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Not allowed" }, { status: 401 });
  }
  const r = await runMessageJobs();
  return NextResponse.json(r, { status: "error" in r ? 502 : 200 });
}
