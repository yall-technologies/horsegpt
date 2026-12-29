import "server-only";
import type { NotDone } from "./job-file";

/** Nobody was there to ask: the paper keeps its place in line and all its tries. */
export const NO_AI: NotDone = { error: "no AI is allowed or reachable", retry: true, noAi: true };
