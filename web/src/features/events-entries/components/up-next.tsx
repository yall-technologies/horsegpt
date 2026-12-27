import { clock, when } from "@/lib/events-core";
import { Icon } from "@core/ui/icons";
import { cx } from "@core/ui/cx";
import type { MyDraw } from "../domain/riders-ahead";

const ahead = (n: number) => (n === 0 ? "You're next" : `${n} ${n === 1 ? "rider" : "riders"} ahead`);

/** The member's own runs, soonest first: how many riders are ahead and about when. Turns gold when it's nearly time. */
export function UpNext({ draws, tz, soon }: { draws: MyDraw[]; tz: string; soon: number }) {
  if (!draws.length) return null;
  return (
    <ul className="grid gap-2 md:grid-cols-2" aria-label="Your runs">
      {draws.map((d) => {
        const near = !d.done && d.ahead !== null && d.ahead <= soon;
        return (
          <li key={d.entryId} className={cx("flex items-center gap-3 rounded-[14px] border p-4", near ? "border-gold bg-gold-soft" : "border-line bg-card")}>
            <span className="grid h-14 min-w-14 place-items-center rounded-[12px] bg-ink px-2 text-[22px] font-bold text-white num"><span className="sr-only">Draw </span>#{d.draw}</span>
            <div className="min-w-0">
              <p className="font-semibold long-text">{d.className}{d.horse ? ` · ${d.horse}` : ""}</p>
              {d.done && <p className="flex items-center gap-1.5 text-[15px]"><Icon name="check" size={16} className="text-ok" />Done</p>}
              {d.upNow && <p className="text-[15.5px] font-semibold">You&apos;re up now</p>}
              {!d.done && !d.upNow && (
                <p className="text-[15.5px]">{d.ahead !== null && <strong>{ahead(d.ahead)}. </strong>}{d.postedAt ? `Posted for ${when(d.postedAt, tz)}` : d.guessAt ? `About ${clock(d.guessAt, tz)}, our guess` : "No time posted"}</p>
              )}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
