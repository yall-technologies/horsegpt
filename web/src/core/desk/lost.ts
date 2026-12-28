import { unstable_rethrow } from "next/navigation";
import { TRY_AGAIN } from "./words";

/** When a tap never reaches the server, the screen says so and keeps what was typed, instead of being swapped for an error page. */
export const orLost = <S>(action: (prev: S, form: FormData) => Promise<S>, lost: S) => async (prev: S, form: FormData): Promise<S> => {
  try {
    return await action(prev, form);
  } catch (e) {
    unstable_rethrow(e);
    return lost;
  }
};

/** The same for one answer asked for from a button, such as a draft. */
export async function askedOrLost<T>(call: Promise<T>): Promise<T | { ok: false; error: string }> {
  try {
    return await call;
  } catch (e) {
    unstable_rethrow(e);
    return { ok: false, error: TRY_AGAIN };
  }
}
