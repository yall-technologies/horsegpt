import { DATABASE_WAIT_MS } from "./patient-fetch.ts";

// "Signed out" and "couldn't check" are different answers. Mixing them up sent signed-in members to the
// sign-in screen whenever the database was down.
export class ServiceDownError extends Error {
  constructor(what: string) {
    super(`${what} isn't answering`);
    this.name = "ServiceDownError";
  }
}

const SERVER_FAULT = 500;
/** The service failed (no answer, or its own fault), rather than said no. */
export const isDown = (status: number | undefined) => status === 0 || (status ?? 0) >= SERVER_FAULT;

type Claims = Record<string, unknown> & { sub?: string };
type Check = { data: { claims: Claims } | null; error: { name?: string; status?: number } | null };

/** Who the sign-in token names, or null when signed out. Throws ServiceDownError when it can't be checked. */
export async function checkedClaims(ask: () => Promise<Check>, waitMs = DATABASE_WAIT_MS): Promise<Claims | null> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<never>((_, no) => { timer = setTimeout(() => no(new ServiceDownError("Sign-in")), waitMs); });
  try {
    const { data, error } = await Promise.race([ask(), late]);
    if (error && (error.name === "AuthRetryableFetchError" || isDown(error.status))) throw new ServiceDownError("Sign-in");
    return data?.claims ?? null;
  } finally {
    clearTimeout(timer);
  }
}
