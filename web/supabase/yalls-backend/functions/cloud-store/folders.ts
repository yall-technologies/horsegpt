// The folders of the private bucket, and which GitHub job may use each one. This is a security rule, so it stays in code:
// a job gets in only when GitHub itself signs that it runs main's own workflow file in the named environment.

export type Folder = {
  environment: string; // GitHub environment the job runs in; both named here only accept main
  workflows: readonly string[]; // files in .github/workflows
  name: RegExp; // the only file names it takes
  keepAtLeast: number | null; // a number: write once, and trimming never leaves fewer. null: working files, replaced freely
};

const PART = "(\\.part\\d{3})?";
const BACKUP: Folder = {
  environment: "db-live",
  workflows: ["db-backup.yml", "db-backup-drive.yml"],
  name: new RegExp(
    `^horsegpt_app_\\d{8}T\\d{6}Z\\.((dump\\.enc|manifest\\.json)(\\.sha256)?|errors\\.txt|restore_log\\.txt|count_diff\\.txt)${PART}$`,
  ),
  keepAtLeast: 7,
};

export const BUCKET = "locked-backups";
export const REPOSITORY = { id: "1493316473", name: "yall-technologies/horsegpt", ref: "refs/heads/main" } as const;
export const FOLDERS: Readonly<Record<string, Folder>> = {
  nightly: BACKUP,
  "before-changes": BACKUP, // its own folder, so a busy day of database changes never pushes out the nightly ones
  pulls: {
    environment: "data-pulls",
    workflows: ["data-pulls.yml"],
    name: new RegExp(`^state\\.tar\\.gz${PART}$`),
    keepAtLeast: null,
  },
};

const STAMP = /^horsegpt_app_(\d{8}T\d{6}Z)\./;
const LAST_SAVED = ".manifest.json.sha256"; // saved last, so a backup that has it is whole

/** The files to take out so that `keep` whole backups stay. A half-saved one goes once it is older than all of those. */
export function tooOld(names: readonly string[], keep: number): string[] {
  const whole = names.filter((n) => n.endsWith(LAST_SAVED)).map((n) => STAMP.exec(n)?.[1] ?? "").sort().reverse();
  const oldestKept = whole[keep - 1];
  if (oldestKept === undefined) return [];
  return names.filter((n) => (STAMP.exec(n)?.[1] ?? oldestKept) < oldestKept);
}
