import type { ReactNode } from "react";
import { Badge, Card } from "@core/ui";
import { plainStatus } from "@features/admin-studio";
import { backupWords, BUILD_WORDS, JOB_WORDS } from "@core/observability/plain-words";
import { COMPARED_WORDS } from "@core/observability/database-changes";
import type { CiState, CommandCenterSnapshot } from "@core/observability/commandCenterSnapshot";

type Tone = "ok" | "warn" | "danger" | "neutral";
const CI_TONE: Record<CiState, Tone> = { passing: "ok", pending: "warn", failing: "danger", unknown: "neutral" };
const DB_TONE = { healthy: "ok", degraded: "warn", unavailable: "danger" } as const;
const DAY: Intl.DateTimeFormatOptions = { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" };

export const ciTone = (s: CiState): Tone => CI_TONE[s];
export function formatDay(iso: string | null): string {
  const d = new Date(iso ?? "");
  return Number.isNaN(d.getTime()) ? "Not recorded" : d.toLocaleString("en-US", DAY);
}

function Box({ name, tone, badge, big, children }: { name: string; tone: Tone; badge: string; big: string; children?: ReactNode }) {
  return (
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-[15px] font-semibold text-muted">{name}</h2>
        <Badge tone={tone}>{badge}</Badge>
      </div>
      <p className="mt-2 break-words text-2xl font-bold text-ink">{big}</p>
      <div className="mt-1 grid gap-1 break-words text-[14px] text-muted">{children}</div>
    </Card>
  );
}

const share = (part: number, all: number) => `${part.toLocaleString("en-US")} of ${all.toLocaleString("en-US")}`;

/** One box for each real system. A box with nothing to read says so; it never shows a guess, a blank or Off. */
export function LiveBoxes({ snapshot: s, waiting }: { snapshot: CommandCenterSnapshot | null; waiting: string }) {
  if (!s) return <Card><p role="status" className="text-[15px] text-muted">{waiting}</p></Card>;
  const { repo, database: db, runner, scorecards: sc } = s;
  const [last] = runner.jobs;
  const roadmap = sc.completedMilestones !== null && sc.totalMilestones !== null ? share(sc.completedMilestones, sc.totalMilestones) : null;
  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
      <Box name="Newest code (GitHub)" tone={repo.status === "live" ? "ok" : "warn"} badge={plainStatus(repo.status)} big={repo.latestCommitSha ?? "Not known"}>
        <p className="text-ink">{repo.latestCommitMessage ?? repo.note}</p>
        <p>Saved: {formatDay(repo.latestCommitAtIso)}</p>
      </Box>
      <Box name="Live site (Vercel)" tone={ciTone(repo.siteBuild)} badge={BUILD_WORDS[repo.siteBuild]} big={repo.siteCommitSha ?? "Not known"}>
        {repo.siteCommitSha === null ? <p>This copy wasn&rsquo;t built by Vercel, so it has no version.</p>
          : repo.latestCommitSha && <p className="text-ink">{repo.siteCommitSha === repo.latestCommitSha ? "The site runs the newest code." : "The site isn’t on the newest code yet."}</p>}
        <p>Newest build: {formatDay(repo.siteBuildAtIso)}</p>
      </Box>
      <Box name="Database (Supabase)" tone={DB_TONE[db.status]} badge={plainStatus(db.status)} big={db.migrationCount === null ? "Not known" : `${db.migrationCount.toLocaleString("en-US")} changes in the code`}>
        <p className="font-semibold text-[#0B6E66]">{db.latencyMs === null ? "Speed not known" : `Answered in ${db.latencyMs} ms`}</p>
        <p className="text-ink">{COMPARED_WORDS[db.changes.compared]}{db.changes.comparedAtIso ? `, ${formatDay(db.changes.comparedAtIso)}` : ""}.</p>
        <p className="text-ink">{backupWords(db.backup, formatDay)}.</p>
        {db.changes.count === null && <p>GitHub didn&rsquo;t say how many changes there are.</p>}
        {db.note && <p>{db.note}</p>}
      </Box>
      <Box name="Mac Studio" tone={last ? ciTone(last.result) : "neutral"} badge={last ? `Last job ${JOB_WORDS[last.result]}` : "Not known"} big={last ? formatDay(last.atIso) : "Not known"}>
        {runner.jobs.map((j) => <p key={`${j.name}${j.atIso}`} className="text-ink">{j.name}: {JOB_WORDS[j.result]}, {formatDay(j.atIso)}</p>)}
        {runner.note && <p>{runner.note}</p>}
      </Box>
      <Box name="Launch checks" tone="neutral" badge={sc.checks ? "Counted from the gate" : "Not known"} big={sc.checks ? `${share(sc.checks.proven, sc.checks.total)} proven` : "Not known"}>
        <p>{sc.checks ? "A check is proven only when the whole app passes it, with proof." : "The list didn’t load. It tries again by itself."}</p>
      </Box>
      <Box name="Roadmap" tone="neutral" badge={sc.buildProgressPct === null ? "Not known" : `${sc.buildProgressPct}% done`} big={roadmap ? `${roadmap} live` : "Not known"}>
        <p>{roadmap ? "Items marked done and live on the Roadmap screen." : "The roadmap didn’t load."}</p>
      </Box>
    </div>
  );
}
