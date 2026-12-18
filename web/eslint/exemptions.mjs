// The ONLY files the 300-line law skips. Adding to this list needs Kinnon's yes by name.
// Generated database types, migrations (and their undo files), lockfiles and test fixtures.
export const LINE_LAW_EXEMPT = [
  "types/database*.ts",
  "**/*.generated.ts",
  "supabase/migrations/**",
  "supabase/undo/**",
  "**/package-lock.json",
  "tests/fixtures/**",
];
