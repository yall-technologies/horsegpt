import { backupWords, BUILD_WORDS, JOB_WORDS, waitingWords } from "../../../core/observability/plain-words.ts";
import type { StudioTelemetrySnapshot } from "../server/telemetry";

const NOT_KNOWN = "not known";
const USD_DECIMALS = 2;
const JOB_TIME: Intl.DateTimeFormatOptions = { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" };
const usd = (n: number | null) => (n === null ? NOT_KNOWN : `$${n.toFixed(USD_DECIMALS)}`);

const jobTime = (iso: string) => new Date(iso).toLocaleString("en-US", JOB_TIME);

function mac({ lastJob, known }: StudioTelemetrySnapshot["runner"]): string {
  if (!lastJob) return known ? "No job on record" : "Not known, GitHub didn't answer";
  return `${known ? "Last job" : "Last job we know of"} ${JOB_WORDS[lastJob.result]}, ${jobTime(lastJob.atIso)}`;
}

function site({ build, onNewest }: StudioTelemetrySnapshot["website"]): string {
  return `${BUILD_WORDS[build]}${onNewest === null ? "" : onNewest ? ", on the newest code" : ", not on the newest code yet"}`;
}

/** The six boxes on Admin Home. A source that didn't answer reads "not known", never zero. */
export function stripValues(d: Omit<StudioTelemetrySnapshot, "generatedAt">): [string, string][] {
  return [
    ["Code changes", d.github.ok ? waitingWords(d.github.openPrCount, d.github.checks) : "Not known, GitHub didn't answer"],
    ["Website", site(d.website)],
    ["Database", `${d.database.ok ? `Working, failed jobs: ${d.database.openDlq ?? NOT_KNOWN}` : "Needs a look"}. ${backupWords(d.backup, jobTime)}`],
    ["Mac Studio", mac(d.runner)],
    ["Payments", `${d.finance.stripeConfigured ? "Connected" : "Not connected"}, records: ${d.finance.ledgerEntries ?? NOT_KNOWN}`],
    ["AI cost this month", `${usd(d.ai.monthSpentUsd)} of ${usd(d.ai.monthCapUsd)}. AI calls that failed in the last day: ${d.ai.failedPct === null ? NOT_KNOWN : `${d.ai.failedPct}%`}`],
  ];
}
