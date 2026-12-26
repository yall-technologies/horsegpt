import Link from "next/link";
import { statusWords } from "@/lib/events-core";
import { Icon } from "@core/ui/icons";
import { ROW_SIZE } from "../config/finder";
import type { Found } from "../data/find";
import { tagOf } from "./event-card";

export function ClosingSoon({ rows, now }: { rows: Found[]; now: Date }) {
  const closing = rows.filter((e) => /^closes_in_/.test(tagOf(e, now))).sort((a, b) => (a.entries_close_at ?? "").localeCompare(b.entries_close_at ?? ""));
  if (!closing.length) return null;
  return (
    <div role="status" className="flex gap-3 rounded-[16px] border border-gold-line bg-gold-soft px-4 py-3.5">
      <Icon name="bell" className="mt-1 shrink-0 text-gold-ink" />
      <div className="min-w-0">
        <p className="font-semibold">Entries closing soon</p>
        <ul className="mt-1 grid gap-0.5">
          {closing.slice(0, ROW_SIZE).map((e) => (
            <li key={e.id}><Link href={`/events/${e.slug}`} className="font-semibold text-teal-dark underline underline-offset-4">{e.name}</Link>
              {e.kind === "race" ? " (race)" : ""}: {statusWords(tagOf(e, now)).label.toLowerCase()}{e.entered ? " · you're entered" : ""}</li>
          ))}
        </ul>
      </div>
    </div>
  );
}
