import "server-only";
import { NoModelAvailable } from "@core/ai";

/** True when no AI account could take the job, so the file itself was never judged. */
export const aiDown = (e: unknown): boolean => e instanceof NoModelAvailable && e.down;
