import { resolveSmartLink } from "../services/resolve-smart-link";
import { smartLinkHint } from "../services/smart-link-hint";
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
          <p>
            Intent {link.intent}. Campaign {link.campaignTag ?? "none"}.
            Continue with your invite to bind the matched record.
            {phoneHint ? ` Phone ends in ${phoneHint}.` : ""}
          </p>
        ) : (
          <p role="alert" className="error-box">Ask the person who sent this link for a new one.</p>
        )}
      </div>
    </SetupFrame>
  );
}
