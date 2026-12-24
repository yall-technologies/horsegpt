import "server-only";
import { REQUEST_ID_HEADER } from "./request-id";
import { currentRequestId } from "./current-request-id";

/** fetch for our own database: it carries the request's number, so a database row can be traced to the visit that made it. */
export const tracedFetch: typeof fetch = async (input, init) => {
  const id = await currentRequestId();
  if (!id) return fetch(input, init);
  const headers = new Headers(init?.headers ?? (input instanceof Request ? input.headers : undefined));
  headers.set(REQUEST_ID_HEADER, id);
  return fetch(input, { ...init, headers });
};
