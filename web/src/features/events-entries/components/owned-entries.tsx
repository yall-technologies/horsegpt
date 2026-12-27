import Link from "next/link";
import { dateRange, ENTRY_STATUS } from "@/lib/events-core";
import { ownedEntries } from "../data/owned-entries";
import { Line, linkClass, Section } from "./section";

/** Entries someone else sent on a horse this member owns. Nothing shows when there are none, but a failed read says so. */
export async function OwnedEntries({ today }: { today: string }) {
  const { rows, failed } = await ownedEntries(today);
  if (failed) return <Section id="owned" title="Your horses, entered by others"><Line>These can&apos;t be read right now. Try again in a minute.</Line></Section>;
  if (!rows.length) return null;
  return (
    <Section id="owned" title="Your horses, entered by others">
      <ul className="grid gap-2">
        {rows.map((r) => r.events && (
          <li key={r.id} className="grid gap-1 rounded-[14px] border border-line bg-card p-4 long-text">
            <p><Link href={`/events/${r.events.slug}`} className={linkClass}>{r.events.name}</Link> <span className="text-muted num">{dateRange(r.events.starts_on, r.events.ends_on)}</span></p>
            <p className="font-semibold">{r.classes?.name ?? "Class not set"}</p>
            <p className="text-[15px]">{[r.horse_name ?? r.animals?.name, r.rider_name && `ridden by ${r.rider_name}`].filter(Boolean).join(" · ")}</p>
            <p className="text-[15px] text-muted">{ENTRY_STATUS[r.status] ?? "Entered"}</p>
          </li>
        ))}
      </ul>
    </Section>
  );
}
