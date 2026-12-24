import { Button } from "@core/ui";
import { trackAttrs } from "@features/admin-support";
import { resolveSmartLink } from "../services/resolve-smart-link";
import { smartLinkHint } from "../services/smart-link-hint";
import { claimByToken } from "../actions/claim-by-token";
import { SetupFrame } from "./setup-frame";

export async function ClaimLinkPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const link = await resolveSmartLink(token);
  const open = link.status === "ok";
  const phoneHint = open ? await smartLinkHint(token, token, "phone") : null;
  return (
    <SetupFrame step={1}>
      <div className="grid gap-4">
        <h1>{open ? "Claim this profile" : "This claim link is closed"}</h1>
        {open ? (
          <form action={claimByToken} className="grid gap-3" {...trackAttrs("claim_started", { kind: "profile" })}>
            <p>
              This signed claim link opens a matched record. Continue with your invite to bind it.
              {phoneHint ? ` Phone ends in ${phoneHint}.` : ""}
            </p>
            <input type="hidden" name="token" value={token} />
            <input type="hidden" name="entity" value={link.targetEntityUuid ?? ""} />
            <Button type="submit" variant="primary">Claim this profile</Button>
          </form>
        ) : (
          <p role="alert" className="error-box">Ask the person who sent this link for a new one.</p>
        )}
      </div>
    </SetupFrame>
  );
}
