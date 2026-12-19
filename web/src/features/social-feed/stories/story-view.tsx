import { Photo } from "@core/ui";
import type { Story } from "./story-data";

// One story: the photo or video full width, caption under it.
export function StoryView({ s, label }: { s: Story; label: string }) {
  return (
    <figure className="grid gap-2">
      {s.url ? (s.media_kind === "video"
        ? <video src={s.url} controls playsInline preload="metadata" className="w-full rounded-[16px] bg-ink" aria-label={label} />
        : <Photo src={s.url} alt={s.caption ?? label} className="h-auto w-full rounded-[16px] object-cover" />)
        : <p className="text-muted">This story&rsquo;s file isn&rsquo;t available.</p>}
      {s.caption && <figcaption className="long-text">{s.caption}</figcaption>}
    </figure>
  );
}
