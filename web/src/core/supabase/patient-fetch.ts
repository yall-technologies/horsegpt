// Every call a page makes to the database gives up after a set time, so nobody waits on a stuck one for ever.
// These stay in code, not in Admin settings: the settings are in the database that isn't answering.
/** A little more than the 8 seconds the database itself allows a member's question. */
export const DATABASE_WAIT_MS = 10_000;
/** Files are bigger than answers. */
const FILE_WAIT_MS = 60_000;

const isFile = (url: string) => url.includes("/storage/v1/");

/** fetch with a time limit. It fails as "AbortError", which the database client doesn't try three more times. */
export const patientFetch: typeof fetch = async (input, init) => {
  const url = input instanceof Request ? input.url : String(input);
  const limit = AbortSignal.timeout(isFile(url) ? FILE_WAIT_MS : DATABASE_WAIT_MS);
  try {
    return await fetch(input, { ...init, signal: init?.signal ? AbortSignal.any([init.signal, limit]) : limit });
  } catch (e) {
    if (limit.aborted) throw new DOMException("No answer in time", "AbortError");
    throw e;
  }
};
