import Link from "next/link";
import { Badge } from "@core/ui/badge";
import { Icon, type IconName } from "@core/ui/icons";
import { Photo } from "@core/ui/photo";
import { longDate } from "@/lib/care-dates";
import { formatMs } from "@/lib/tools/runs";
import { AUDIENCE_WORDS, type Audience, type RunCard } from "../domain/run-types";

const AUDIENCE_ICON: Record<Exclude<Audience, "everyone">, IconName> = { followers: "user", team: "profiles", only_me: "lock" };

/** One run as a tappable card: its picture with the time on it, then who, when and where. */
export function RunCardLink({ run, picture }: { run: RunCard; picture?: string }) {
  return (
    <Link href={`/video/${run.log_id}`} className="flex h-full min-h-11 flex-col overflow-hidden rounded-[16px] border border-line bg-card text-ink no-underline hover:bg-side hover:text-ink">
      <span className="relative block aspect-video w-full bg-teal-soft">
        {picture ? <Photo src={picture} alt="" className="absolute inset-0 h-full w-full object-cover" />
          : <span aria-hidden="true" className="absolute inset-0 grid place-items-center text-teal"><Icon name="video" size={32} /></span>}
        {run.best_ms !== null && <span className="num absolute bottom-2 left-2 rounded-[10px] bg-ink px-2.5 py-1 text-[24px] font-bold tabular-nums leading-tight text-white">{formatMs(run.best_ms)}</span>}
      </span>
      <span className="grid gap-1 px-4 py-3">
        <span className="font-bold long-text">{run.horse_name ?? "No horse picked"}</span>
        <span className="text-[14px] text-muted long-text">{longDate(run.run_on)}{run.arena ? ` · ${run.arena}` : ""}</span>
        {!run.mine && <span className="text-[14px] text-muted long-text">{run.owner_name}</span>}
        <span className="flex flex-wrap items-center gap-1.5">
          {run.is_best && <Badge tone="gold">Best</Badge>}
          {run.official_ms !== null && <Badge tone="ok">Official time</Badge>}
          {run.mine && run.audience !== "everyone" && (
            <Badge><Icon name={AUDIENCE_ICON[run.audience]} size={14} />{AUDIENCE_WORDS[run.audience].name}</Badge>
          )}
          {run.tags.map((t) => <Badge key={t} tone="teal" className="long-text">{t}</Badge>)}
        </span>
      </span>
    </Link>
  );
}
