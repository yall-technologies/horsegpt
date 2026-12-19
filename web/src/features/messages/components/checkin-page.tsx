import Link from "next/link";
import type { Metadata } from "next";
import { Icon } from "@core/ui";
import { getTz } from "@core/config/tz";
import { LoadFailed } from "@/components/social/states";
import { checkins } from "../services/checkins";
import { listThreads } from "../services/list-threads";
import { CheckinStartForm } from "./checkin-start-form";

export const checkinMetadata: Metadata = { title: "Check In" };

// /messages/checkin (BarnLine M19): start a Check In and see the ones running.
export async function CheckinPage() {
  const [mine, threads, tz] = await Promise.all([checkins(), listThreads(), getTz()]);
  const contacts = threads.rows.filter((t) => t.other_id).map((t) => ({ id: t.other_id, name: t.other_name }));
  return (
    <div className="mx-auto grid max-w-[760px] gap-3">
      <Link href="/messages" className="inline-flex min-h-12 items-center gap-1 font-semibold"><Icon name="chevronLeft" size={18} />All messages</Link>
      <h1 className="text-[24px]">Check In</h1>
      {mine.state === "error" ? <LoadFailed what="your Check Ins" href="/messages/checkin" /> : mine.rows.length > 0 && (
        <ul className="grid divide-y divide-line overflow-hidden rounded-[16px] border border-line bg-card" aria-label="Running">
          {mine.rows.map((c) => (
            <li key={c.id}>
              <Link href={`/messages/checkin/${c.id}`} className="grid min-h-12 gap-0.5 p-3 no-underline">
                <span className="font-semibold text-ink">{c.status === "alerted" ? "Missed: tap I'm OK" : "Running"} · {c.contact_name}</span>
                <span className="text-[14px] text-muted">Due {new Date(c.due_at).toLocaleString("en-US", { timeZone: tz, dateStyle: "medium", timeStyle: "short" })}{c.destination ? ` · ${c.destination}` : ""}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      <CheckinStartForm contacts={contacts} />
    </div>
  );
}
