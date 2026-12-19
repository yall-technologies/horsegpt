import type { SourceTag } from "../extract-core-shared.ts";

// One person across every file: roles on the paper, roles on a report, and where each came from.
export type PersonTally = { name: string; paperRoles: string[]; reportRoles: { role: string; years: string | null; horse: string }[]; sources: SourceTag[] };
