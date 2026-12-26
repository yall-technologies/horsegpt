// The folders of the private bucket, and which GitHub job may use each one. This is a security rule, so it stays in code:
// a job gets in only when GitHub itself signs that it runs main's own workflow file in the named environment.

import type { File } from "./storage.ts";

export type Folder = {
  environment: string; // GitHub environment the job runs in; both named here only accept main
  workflows: readonly string[]; // files in .github/workflows
  name: RegExp; // the only file names it takes
  last: string; // the ending saved last, so a backup that has it is whole
  keepAtLeast: number | null; // a number: write once, and trimming never leaves fewer days of backups. null: working files, replaced freely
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
  },
  pulls: {
    environment: "data-pulls",
    workflows: ["data-pulls.yml"],
    name: new RegExp(`^state\\.tar\\.gz${PART}$`),
    last: ".gz",
    keepAtLeast: null,
  },
};

const STAMP = /_(\d{8}T\d{6}Z)\./;
const DAY_LETTERS = 10; // 2026-12-26 of the time the storage wrote down
const dayOf = (saved: string) => saved.slice(0, DAY_LETTERS);
const stampOf = (name: string) => STAMP.exec(name)?.[1] ?? name;

/** The files to take out so that the whole backups of the newest `keep` days stay. The days are the storage's own, never
 *  the date in a name, and many backups on one day count once. A half-saved one goes once it is older than all of those. */
export function tooOld(files: readonly File[], keep: number, last: string): string[] {
  const days = new Set(files.filter((f) => f.name.endsWith(last)).map((f) => dayOf(f.saved)));
  const oldestKept = [...days].sort().reverse()[keep - 1];
  if (oldestKept === undefined) return [];
  const newestPart = new Map<string, string>(); // a backup saved around midnight goes or stays as one
  for (const f of files) {
    const stamp = stampOf(f.name), day = dayOf(f.saved);
    if (day > (newestPart.get(stamp) ?? "")) newestPart.set(stamp, day);
  }
  return files.map((f) => f.name).filter((n) => (newestPart.get(stampOf(n)) ?? oldestKept) < oldestKept);
}
