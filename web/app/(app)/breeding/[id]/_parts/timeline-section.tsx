import { longDate } from "@/lib/care-dates";
import { Section } from "@/components/breeding/bits";
import type { buildTimeline } from "./timeline-lib";

export function TimelineSection({ timeline }: { timeline: ReturnType<typeof buildTimeline> }) {
  return (
    <Section id="tl-h" title="Timeline">
      {!timeline.length ? <p className="text-muted">Nothing logged yet.</p> : (
        <ol className="grid gap-0 border-l-2 border-line pl-4">
          {timeline.map((t) => (
            <li key={t.key} className="relative pb-4">
              <span aria-hidden="true" className="absolute -left-[23px] top-1.5 h-3 w-3 rounded-full border-2 border-teal bg-card" />
              <p className="text-[14px] text-muted num">{longDate(t.on)} · {t.kind}</p>
              <p className="font-semibold long-text">{t.title}</p>
              {t.note && <p className="text-[15px] long-text">{t.note}</p>}
            </li>
          ))}
        </ol>
      )}
    </Section>
  );
}
