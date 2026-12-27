import "server-only";
import { AiBlocked } from "@core/ai";
import { aiDown } from "./ai-down";

/** The AI was down, or paused in between: nothing is wrong with the file, so it waits its turn again. */
export const aiNotNow = (e: unknown): boolean => aiDown(e) || e instanceof AiBlocked;
