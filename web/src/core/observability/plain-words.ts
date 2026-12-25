import type { CiState } from "./commandCenterSnapshot";

/** What Vercel's build and a Mac Studio job came to, in the words both admin screens use. */
export const BUILD_WORDS: Record<CiState, string> = { passing: "Built", pending: "Building now", failing: "Build failed", unknown: "Not known" };
export const JOB_WORDS: Record<CiState, string> = { passing: "worked", pending: "running now", failing: "failed", unknown: "result not known" };
