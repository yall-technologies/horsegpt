// The folders of the private bucket, and which GitHub job may use each one. This is a security rule, so it stays in code:
// a job gets in only when GitHub itself signs that it runs main's own workflow file in the named environment.

import type { File } from "./storage.ts";

export type Folder = {
  environment: string; // GitHub environment the job runs in; both named here only accept main
  workflows: readonly string[]; // files in .github/workflows
  name: RegExp; // the only file names it takes
  last: string; // the ending saved last, so a backup that has it is whole
  keepAtLeast: number | null; // a number: write once, and trimming never leaves fewer days of backups. null: working files, replaced freely
  mostPerDay: number | null; // trimming leaves this many whole ones of one day: the day's first, and its newest
};

const PART = "(\\.part\\d{3})?";
const BACKUP: Folder = {
  environment: "db-live",
  workflows: ["db-backup.yml", "db-backup-drive.yml"],
  name: new RegExp(
    `^horsegpt_app_\\d{8}T\\d{6}Z\\.((dump\\.enc|manifest\\.json)(\\.sha256)?|(errors|restore_log|count_diff)\\.txt\\.enc)${PART}$`,
  ),
  last: ".manifest.json.sha256",
  keepAtLeast: 7,
  mostPerDay: null,
};

export const BUCKET = "locked-backups";
export const REPOSITORY = { id: "1493316473", name: "yall-technologies/horsegpt", ref: "refs/heads/main" } as const;
export const FOLDERS: Readonly<Record<string, Folder>> = {
  nightly: BACKUP,
  "before-changes": BACKUP, // its own folder, so a busy day of database changes never pushes out the nightly ones
  "results-before": { // the whole results database, right before a repair of it. It never leaves its own project
    environment: "data-pulls",
    workflows: ["backend-apply.yml"],
    name: new RegExp(`^yalls_backend_\\d{8}T\\d{6}Z\\.dump(\\.sha256)?${PART}$`),
    last: ".dump.sha256",
    keepAtLeast: 3,
    mostPerDay: 3, // about 2.4 GB each
  },
  pulls: {
    environment: "data-pulls",
    workflows: ["data-pulls.yml"],
    name: new RegExp(`^state\\.tar\\.gz${PART}$`),
    last: ".gz",
    keepAtLeast: null,
    mostPerDay: null,
  },
};

const STAMP = /_(\d{8}T\d{6}Z)\./;
const DAY_LETTERS = 10; // 2026-12-26 of the time the storage wrote down
const dayOf = (saved: string) => saved.slice(0, DAY_LETTERS);
const stampOf = (name: string) => STAMP.exec(name)?.[1] ?? name;

/** When each backup was saved, by its stamp: the newest time of its files, so one saved around midnight stays whole. */
function savedTimes(files: readonly File[]): Map<string, string> {
  const times = new Map<string, string>();
  for (const f of files) if (f.saved > (times.get(stampOf(f.name)) ?? "")) times.set(stampOf(f.name), f.saved);
  return times;
}

/** The files to take out so that the whole backups of the newest `keep` days stay. The days are the storage's own, never
 *  the date in a name, and many backups on one day count once. A half-saved one goes once it is older than all of those. */
export function tooOld(files: readonly File[], keep: number, { last, mostPerDay }: Pick<Folder, "last" | "mostPerDay">): string[] {
  const times = savedTimes(files);
  const byDay = new Map<string, string[]>();
  for (const f of files.filter((each) => each.name.endsWith(last))) {
    const stamp = stampOf(f.name), day = dayOf(times.get(stamp) ?? f.saved);
    byDay.set(day, [...(byDay.get(day) ?? []), stamp]);
  }
  const oldestKept = [...byDay.keys()].sort().reverse()[keep - 1] ?? "";
  const timeOf = (stamp: string) => times.get(stamp) ?? "";
  const spare = mostPerDay === null ? [] : [...byDay.values()].flatMap((stamps) =>
    stamps.length <= mostPerDay ? [] : stamps.sort((a, b) => timeOf(a).localeCompare(timeOf(b))).slice(1, 1 - mostPerDay));
  const gone = new Set(spare);
  return files.map((f) => f.name).filter((n) => gone.has(stampOf(n)) || dayOf(timeOf(stampOf(n))) < oldestKept);
}
