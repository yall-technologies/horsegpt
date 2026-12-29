import "server-only";
import type { ModelMessage } from "ai";
import { poolSlots, NoModelAvailable, type AiJob, type Slot } from "./pool";
import type { Route } from "./model-route";

// Which models answer comes from the admin AI accounts pool (Admin > AI accounts; change file 20261219042400):
// each route is a preset (fast, tools, deep, vision) whose models, accounts, priorities and traffic shares are rows.
// No model name, key or address lives in code. The one place that opens a model connection.
export { NoModelAvailable, type Slot };
export const FIRST_CHUNK_MS = 12_000;

/** The models Admin allows for this job on a route, best first (lowest priority number, then traffic share; cooling accounts skipped). */
export const slots = (route: Route, job: AiJob): Promise<Slot[]> => poolSlots(route, job);

export const charsIn = (o: { system?: string; messages?: ModelMessage[]; prompt?: string }) =>
  (o.system?.length ?? 0) + (o.prompt?.length ?? 0) + JSON.stringify(o.messages ?? []).length;
