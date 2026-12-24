// Every call a page makes to the database gives up after a set time, so nobody waits on a stuck one for ever.
// These stay in code, not in Admin settings: the settings are in the database that isn't answering.
/** A little more than the 8 seconds the database itself allows a member's question. */
export const DATABASE_WAIT_MS = 10_000;
/** The longest any job on the site may run. */
const JOB_WAIT_MS = 300_000;
/** Files are bigger than answers. */
const FILE_WAIT_MS = 60_000;
/** Once a service (data or sign-in) left one call waiting, its next ones wait only this long, until it answers again. */
const STUCK_WAIT_MS = 1500;
const STUCK_FOR_MS = 15_000;
const stuckUntil = new Map<string, number>();
const serviceOf = (url: string) => new URL(url).pathname.split("/")[1] ?? "";

const isFile = (url: string) => url.includes("/storage/v1/");

/** fetch with a time limit. It fails as "AbortError", which the database client doesn't try three more times. */
const withLimit = (waitMs: number, hurries: (method: string) => boolean): typeof fetch => async (input, init) => {
  const url = input instanceof Request ? input.url : String(input);
  const service = serviceOf(url);
  const stuck = Date.now() < (stuckUntil.get(service) ?? 0) && hurries(init?.method ?? "GET");
  const limit = AbortSignal.timeout(isFile(url) ? Math.max(FILE_WAIT_MS, waitMs) : stuck ? STUCK_WAIT_MS : waitMs);
  try {
    const res = await fetch(input, { ...init, signal: init?.signal ? AbortSignal.any([init.signal, limit]) : limit });
    stuckUntil.delete(service);
    return res;
  } catch (e) {
    if (!limit.aborted) throw e;
    stuckUntil.set(service, Date.now() + STUCK_FOR_MS);
    throw new DOMException("No answer in time", "AbortError");
  }
};

/** For calls made as the member. */
export const patientFetch = withLimit(DATABASE_WAIT_MS, () => true);
/** For the server's own calls: jobs may take minutes, so only a plain read is hurried while the database is stuck. */
export const serverFetch = withLimit(JOB_WAIT_MS, (method) => method === "GET");
