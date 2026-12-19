// Types for scripts/mock-w2b.mjs, so typed tests (tests/e2e/w2b-seed.ts) can import its sample barn.
export declare const W2B_TABLES: string[];
export declare function w2bTables(userId: string, mode?: "normal" | "empty" | string, barnId?: string | null): Record<string, Record<string, unknown>[]>;
