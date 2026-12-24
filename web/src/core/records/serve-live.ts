import "server-only";
import { offSources } from "./off-sources";
import { serveRecords, type EventSource } from "./serve-records";

const AT_ONCE = 200;
type Ask = (fn: string, args: Record<string, unknown>) => Promise<unknown>;

/** Every answer from the records database passes here, so a source that is switched off is gone from every screen and from the chat. */
export async function serveLive<T>(fn: string, args: Record<string, unknown>, data: T, ask: Ask): Promise<T> {
  return await serveRecords(await offSources(), fn, args, data, async (src, refs) => {
    const parts = Array.from({ length: Math.ceil(refs.length / AT_ONCE) }, (_, i) => refs.slice(i * AT_ONCE, (i + 1) * AT_ONCE));
    return (await Promise.all(parts.map((p_refs) => ask("horsegpt_event_sources", { p_src: src, p_refs })))).flat() as EventSource[];
  }) as T;
}
