import Link from "next/link";
import { cookies } from "next/headers";
import { asInviteCode, INVITE_COOKIE } from "../domain/kept-invite";
import { inviteWorks } from "../services/invite-works";

/** For someone who opened an invite on this device but hasn't joined yet: the way back to it. */
export async function KeptInvite() {
  const code = asInviteCode((await cookies()).get(INVITE_COOKIE)?.value);
  if (!code || !(await inviteWorks(code))) return null;
  return (
    <p data-testid="kept-invite" className="rounded-[12px] border border-line bg-side px-3.5 py-2.5">
      You opened an invite on this device. <Link href={`/join/${code}`} className="inline-flex min-h-11 items-center font-semibold">Finish joining</Link>
    </p>
  );
}
