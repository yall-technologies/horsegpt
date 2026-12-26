import Link from "next/link";
import { EmptyState, Icon } from "@core/ui";
import { fmtDay } from "@/lib/care-dates";
import type { StoryItem } from "../domain/story";

const YEAR = "2000".length;

export function StoryList({ items, canEdit }: { items: StoryItem[]; canEdit: boolean }) {
  if (!items.length) return <EmptyState icon="clock" title="Nothing here yet" body={canEdit ? "Add a milestone, a photo, a result or a health record and it shows here by date." : "Dated moments show here as the owner adds them."} />;
  return (
    <ol className="ml-2 grid gap-5 border-l-2 border-line pl-5" data-testid="horse-story">
      {items.map((i) => (
        <li key={`${i.kind}-${i.id}`} className="relative">
          <span aria-hidden="true" className="absolute -left-[27px] top-1.5 h-2.5 w-2.5 rounded-full bg-teal" />
          <p className="text-[15px] text-muted tabular-nums">{i.yearOnly ? i.day.slice(0, YEAR) : fmtDay(i.day)} · {i.label}</p>
          <p className="font-semibold long-text">{i.title}</p>
          {i.video && <Link href={i.video} aria-label={`Watch the video of ${i.title}`} className="inline-flex min-h-11 items-center gap-2 font-semibold"><Icon name="video" size={18} />Watch the video</Link>}
          {i.note && <p className="long-text whitespace-pre-wrap">{i.note}</p>}
        </li>
      ))}
    </ol>
  );
}
