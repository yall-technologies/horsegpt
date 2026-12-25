import Link from "next/link";
import { Button } from "@core/ui";
import { claimLinkPageState } from "../services/claim-link-page-state";
import { resolveSmartLink } from "../services/resolve-smart-link";
import { smartLinkHint } from "../services/smart-link-hint";
import { claimByToken } from "../actions/claim-by-token";
import { SetupFrame } from "./setup-frame";

type Props = { params: Promise<{ token: string }>; searchParams: Promise<{ claim?: string }> };

export async function ClaimLinkPage({ params, searchParams }: Props) {
  const [{ token }, { claim }] = await Promise.all([params, searchParams]);
  if (claim === "asked") {
    return (
      <SetupFrame step={1}>
        <div className="grid gap-4">
          <h1>Your claim is in</h1>
          <p role="status">A member sent you this link, so HorseGPT staff will check that the page is yours. You&apos;ll get a notice when it&apos;s decided.</p>
          <p><Link className="tap-link" href="/account">Go to your account</Link></p>
        </div>
      </SetupFrame>
    );
  }
  if (claim === "full") {
    return (
      <SetupFrame step={1}>
        <div className="grid gap-4">
          <h1>That&apos;s all your claims for today</h1>
          <p role="status">Staff check each one by hand. Open this link again tomorrow to send this claim.</p>
          <p><Link className="tap-link" href="/account">Go to your account</Link></p>
        </div>
      </SetupFrame>
    );
  }
  const link = await resolveSmartLink(token);
  const page = link.status === "ok" ? await claimLinkPageState(token) : null;
  if (page?.state === "mine") {
    return (
      <SetupFrame step={1}>
        <div className="grid gap-4">
          <h1>This page is yours</h1>
          {page.name && <p className="text-[19px] font-semibold">{page.name}</p>}
          <p role="status">It&apos;s in your name. There&apos;s nothing left to do with this link.</p>
          <p><Link className="tap-link" href="/account">Go to your account</Link></p>
        </div>
      </SetupFrame>
    );
  }
  const open = page?.state === "open" && claim !== "refused";
  const phoneHint = open ? await smartLinkHint(token, token, "phone") : null;
  return (
    <SetupFrame step={1}>
      <div className="grid gap-4">
        <h1>{open ? "Claim this profile" : "This link can't claim this page"}</h1>
        {open ? (
          <form action={claimByToken} className="grid gap-3">
            {page.name && <p className="text-[19px] font-semibold">{page.name}</p>}
            <p>
              Is this page yours? Claim it to keep it in your name.
              {phoneHint ? ` Phone ends in ${phoneHint}.` : ""}
            </p>
            <input type="hidden" name="token" value={token} />
            <input type="hidden" name="entity" value={link.targetEntityUuid ?? ""} />
            <Button type="submit" variant="primary">Claim this profile</Button>
          </form>
        ) : (
          <p role="alert" className="error-box">The link may have run out, or the page may already belong to someone. Ask the person who sent it for a new one.</p>
        )}
      </div>
    </SetupFrame>
  );
}
