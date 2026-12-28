import { ButtonLink, Card, ErrorState } from "@core/ui";
import { isUuid, timeLeft } from "../domain/member-look-words";
import { openLook } from "../server/member-look";
import { NotOnYet, when } from "./bits";
import { EndLook } from "./member-look-end";
import { LookView } from "./member-look-view";

const again = <ButtonLink href="/admin/view-as" variant="secondary" size="sm">Start a new look</ButtonLink>;

function Stopped({ text }: { text: string }) {
  return <Card className="grid justify-items-start gap-2"><p className="font-semibold">{text}</p>{again}</Card>;
}

export async function OpenLookPanel({ session }: { session: string }) {
  const r = isUuid(session) ? await openLook(session) : { state: "gone" as const };
  if (r.state === "over") return <Stopped text="This look is over. Nothing from the account is shown anymore." />;
  if (r.state === "gone") return <Stopped text="We can't find that look. Only the person who started a look can open it." />;
  if (r.state === "minor") {
    return (
      <div className="grid justify-items-start gap-2">
        <p className="error-box">Only an active adult&rsquo;s account can be looked at. Nothing is shown.</p>
        <EndLook look={session} />
      </div>
    );
  }
  if (r.state === "missing") return <NotOnYet what="Looking at an account" />;
  if (r.state !== "ok") return <ErrorState title="This look didn't load" body="Reload the page to try again." />;
  const { look } = r;
  return (
    <div className="grid gap-3">
      <Card tone="cream" className="grid justify-items-start gap-2 text-[15px]">
        <p className="font-semibold">You are looking at {look.member.name} (#{look.member.no}). You can&rsquo;t change anything.</p>
        <p role="status">{timeLeft(look.expires_at)}. It closes {when(look.expires_at)}.</p>
        <p className="long-text">They said yes to: {look.consent}</p>
        <EndLook look={look.session} />
      </Card>
      <LookView look={look} />
    </div>
  );
}
