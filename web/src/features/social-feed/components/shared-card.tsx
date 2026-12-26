import Link from "next/link";
import type { EventCard, ResultCard } from "@/lib/social-card";
import { ordinal } from "@/lib/social-core";
import { Icon } from "@core/ui/icons";

const day = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
const BOX = "flex gap-3 rounded-[14px] border border-line bg-side p-3.5";

export function SharedResult({ r }: { r: ResultCard }) {
  return (
    <div className={BOX}>
      <Icon name="ribbon" size={24} className="mt-0.5 text-gold-ink" />
      <div className="min-w-0">
        <p className="font-semibold">{r.place ? `${ordinal(r.place)} place` : "Result"}{r.time_text ? ` · ${r.time_text}` : ""}</p>
        <p className="long-text">{[r.horse_name, r.class_name].filter(Boolean).join(" · ")}</p>
        <p className="text-[14.5px] text-muted long-text">{r.event_name}{r.event_date ? `, ${day(r.event_date)}` : ""}</p>
      </div>
    </div>
  );
}

export function SharedEvent({ e }: { e: EventCard }) {
  return (
    <div className={BOX}>
      <Icon name="flag" size={24} className="mt-0.5 text-teal-dark" />
      <div className="min-w-0">
        <p className="font-semibold long-text">{e.slug ? <Link href={`/events/${e.slug}`} className="text-ink">{e.name}</Link> : e.name}</p>
        {e.starts_on && <p className="text-[14.5px] text-muted">{day(e.starts_on)}</p>}
      </div>
    </div>
  );
}
