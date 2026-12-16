import { Badge } from "@/components/ui/badge";
import { Icon } from "@/components/ui/icons";
import { streamStatus, videoLink } from "@/lib/event-media";
import type { Stream } from "@/lib/data/events-extra";

const when = (iso: string, tz: string) =>
  new Intl.DateTimeFormat("en-US", { timeZone: tz, weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }).format(new Date(iso));

// One stream or replay: embedded when it's YouTube or Vimeo and live or a replay; otherwise a clear link out.
export function StreamCard({ s, now, tz, eventName, embed = true, className }: { s: Stream; now: Date; tz: string; eventName?: string; embed?: boolean; className?: string }) {
  const v = videoLink(s.url);
  const st = streamStatus({ kind: s.kind, isLive: s.is_live, startsAt: s.starts_at, endsAt: s.ends_at }, now);
  const showEmbed = embed && v?.embedUrl && (st === "live" || st === "replay");
  return (
    <article className={`grid gap-3 rounded-[16px] border border-line bg-card p-4 md:p-5 ${className ?? ""}`}>
      <div className="flex flex-wrap items-center gap-2">
        {st === "live" ? <Badge tone="danger"><span aria-hidden="true" className="h-2 w-2 rounded-full bg-error" />Live now</Badge>
          : st === "replay" ? <Badge><Icon name="play" size={15} />Replay</Badge>
            : st === "soon" ? <Badge tone="warn"><Icon name="clock" size={15} />Starts soon</Badge>
              : st === "ended" ? <Badge>Ended</Badge> : <Badge><Icon name="clock" size={15} />Coming up</Badge>}
        {v && <span className="text-[14px] text-muted">on {v.label}</span>}
      </div>
      <div>
        <h3 className="long-text">{s.title}</h3>
        <p className="text-[15px] text-muted">
          {[eventName, s.starts_at ? when(s.starts_at, tz) : s.day ? new Date(`${s.day}T12:00:00Z`).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" }) : null]
            .filter(Boolean).join(" · ")}
        </p>
      </div>
      {showEmbed && (
        <div className="aspect-video overflow-hidden rounded-[12px] border border-line bg-ink">
          <iframe src={v!.embedUrl!} title={`${s.title} video`} className="h-full w-full" loading="lazy" allowFullScreen
            allow="autoplay; encrypted-media; picture-in-picture; fullscreen" referrerPolicy="strict-origin-when-cross-origin" />
        </div>
      )}
      <a href={s.url} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-12 items-center gap-2 font-semibold">
        {showEmbed ? `Open on ${v!.label}` : st === "replay" ? `Watch the replay on ${v?.label ?? "the provider's site"}` : `Watch on ${v?.label ?? "the provider's site"}`}
        <span className="sr-only"> (opens a new tab): {s.title}</span>
      </a>
    </article>
  );
}
