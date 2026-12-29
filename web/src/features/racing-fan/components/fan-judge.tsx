import Link from "next/link";
import { LoadFailed } from "@/components/social/states";
import { need } from "@core/data/need";
import { EmptyState, cx } from "@core/ui";
import { classBoard, fanClasses, type FanEvent } from "../data/fan";
import { FanJudgeBoard } from "./fan-judge-board";
import { FanRun } from "./fan-run";

export async function FanJudge({ ev, cls, base }: { ev: FanEvent; cls: string | null; base: string }) {
  const classes = await fanClasses(ev.id);
  if (classes.state === "error") return <LoadFailed what="the classes" href={`${base}&tab=judge`} />;
  if (classes.rows.length === 0) return <EmptyState icon="ribbon" title="No classes shown yet" body="When the show office posts runs, you can score them here." />;
  const pick = classes.rows.find((c) => c.class_id === cls) ?? need(classes.rows[0], "class");
  const runs = await classBoard(pick.class_id);
  return (
    <div className="grid grid-cols-1 gap-4">
      <p className="text-[15px] text-muted">Score each run the way you see it. When the official score posts, you&rsquo;ll see how close you were. Fan averages show once 3 fans have scored.</p>
      {classes.rows.length > 1 && (
        <nav aria-label="Classes" className="flex flex-wrap gap-2">
          {classes.rows.map((c) => (
            <Link key={c.class_id} href={`${base}&tab=judge&class=${c.class_id}`} aria-current={c.class_id === pick.class_id ? "page" : undefined}
              className={cx("inline-flex min-h-12 items-center rounded-full border-[1.5px] px-4 font-semibold no-underline",
                c.class_id === pick.class_id ? "border-ink bg-soft text-ink" : "border-line text-ink hover:bg-soft")}>
              {c.name}
            </Link>
          ))}
        </nav>
      )}
      <h2 className="text-[18px]">{pick.name}</h2>
      {runs.state === "error" ? <LoadFailed what="the runs" href={`${base}&tab=judge&class=${pick.class_id}`} />
        : runs.rows.length === 0 ? <EmptyState icon="horse" title="No runs yet" body="Runs show here as the show office posts them." />
        : <ul className="grid grid-cols-1 gap-3">{runs.rows.map((r) => <FanRun key={r.result_id} run={r} />)}</ul>}
      <FanJudgeBoard event={ev.id} href={`${base}&tab=judge`} />
    </div>
  );
}
