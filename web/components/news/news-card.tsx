import { Badge, Icon } from "@/components/ui";
import { ago, hostOf } from "@/lib/news-core";
import type { NewsItem } from "@/lib/data/news";

// One headline: source and time, the headline as an underlined link out, a short summary, and a podcast player
// when the episode has an audio file. We never copy the article; the link opens it on their site.
export function NewsCard({ item, now }: { item: NewsItem; now: number }) {
  const when = ago(item.published_at, now);
  return (
    <article className="grid gap-2 rounded-[16px] border border-line bg-card p-4 md:p-5" aria-labelledby={`n-${item.id}`}>
      <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[14.5px] text-muted">
        {item.source_kind === "podcast" ? <Icon name="mic" size={16} className="text-teal" /> : <Icon name="newsfeed" size={16} className="text-teal" />}
        <span className="font-semibold text-ink">{item.source_name}</span>
        {when && <><span aria-hidden="true">·</span><time dateTime={item.published_at ?? undefined}>{when}</time></>}
        {item.source_kind === "podcast" && <Badge tone="teal">Podcast</Badge>}
      </p>
      <h2 id={`n-${item.id}`} className="text-[18px] leading-snug md:text-[19px]">
        <a href={item.link} target="_blank" rel="noopener noreferrer" className="text-ink underline decoration-1 underline-offset-[3px] hover:text-teal-dark long-text">
          {item.title}<span className="sr-only"> (opens {hostOf(item.link) || "their site"} in a new tab)</span>
        </a>
      </h2>
      {item.summary && <p className="text-[15.5px] text-muted long-text">{item.summary}</p>}
      {item.audio_url && (
        <audio controls preload="none" className="mt-1 w-full" aria-label={`Listen: ${item.title}`}>
          <source src={item.audio_url} type={item.audio_type ?? undefined} />
          <a href={item.audio_url} className="underline">Download the episode</a>
        </audio>
      )}
      <p className="text-[13.5px] text-muted">From {hostOf(item.link) || item.source_name}. Read the full story on their site.</p>
    </article>
  );
}
