import { headers } from "next/headers";
import { REQUEST_ID_HEADER, isRequestId } from "./request-id";

/** The number of the request being answered now. Null outside one: a build, a timed job, a test. */
export async function currentRequestId(): Promise<string | null> {
  try {
    const id = (await headers()).get(REQUEST_ID_HEADER);
    return isRequestId(id) ? id : null;
  } catch {
    return null;
  }
}
