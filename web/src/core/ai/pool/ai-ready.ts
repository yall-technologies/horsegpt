import "server-only";
import type { Route } from "../model-route";
import type { AiJob } from "./job-places";
import { NoModelAvailable } from "./no-model";
import { poolSlots } from "./slots";

/** True when an AI is allowed for this job and has an account that can be asked. Asks the AI nothing. */
export async function aiReady(route: Route, job: AiJob): Promise<boolean> {
  try { return (await poolSlots(route, job)).length > 0; } catch (e) {
    if (e instanceof NoModelAvailable) return false;
    throw e;
  }
}
