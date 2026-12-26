export const IMPORTS = { jobs: 100, runsRead: 100, runsShown: 30 } as const;
// The same ranges the database function admin_import_job_set allows.
export const PAGES = { min: 1, max: 150 } as const;
export const SECONDS = { min: 1, max: 30 } as const;
export const MS_PER_SECOND = 1000;
