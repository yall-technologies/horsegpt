import "server-only";
import { cookies } from "next/headers";
import { INVITE_COOKIE } from "../domain/kept-invite";

/** Once someone is signed in, the invite kept on this device has done its job. */
export async function forgetInvite(): Promise<void> {
  (await cookies()).delete(INVITE_COOKIE);
}
