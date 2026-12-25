import type { Metadata } from "next";
import { cancelJoinRequest, claimPage, requestAccess } from "@/lib/data/people";
import { getMyJoinRequest } from "@/lib/data/page-people";
import { PAGE_ROLES, roleName } from "@/lib/people";
import { Flash } from "@/components/people/flash";
import { FrozenBanner } from "@/components/people/people-lists";
import { SubPage } from "@/components/people/sub-page";
import { Button, ButtonLink, Card } from "@core/ui";
import { TrackOnView, trackAttrs } from "@features/admin-support";
import { profileCtx } from "../people/ctx";

export const metadata: Metadata = { title: "Claim this page" };

const METHODS = [
  ["email_domain", "Email at our website's address", "We send a code to an address at your website's domain."],
  ["website_code", "Code on our website", "Put a short code on your website for a day."],
  ["papers", "Our papers or brand certificate", "Upload registration papers, a brand certificate or business papers. Staff check them."],
  ["phone", "Call our public number", "We call the number listed for your business and read you a code."],
] as const;

// Claim or dispute (R21, R23, R25): pages made from uploaded papers start unclaimed; the real owner claims with proof.
// A request to join a claimed page gives its owners 3 days, then goes to staff. Two claimants freeze the page.
export default async function Claim({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ msg?: string }> }) {
  const c = await profileCtx(params);
  const { msg } = await searchParams;
  const here = `/profiles/${c.profile.slug}/claim`;
  const s = c.state;
  const name = c.profile.name;
  const mine = s.claimed && !s.my_access ? await getMyJoinRequest(c.profile.id) : null;
  return (
    <SubPage back={c.back} backLabel={`Back to ${name}`} title={s.claimed ? `Join ${name}` : `Is ${name} yours?`}
      sub={`${c.kindLabel} · ${s.frozen ? "Disputed: evidence under review" : s.claimed ? "Claimed" : "Not claimed yet"}`}>
      <Flash msg={msg} />
      {msg === "claim_sent" && <TrackOnView event="claim_finished" once={`claim:${c.profile.id}`} props={{ kind: "page" }} />}
      {s.frozen && (
        <>
          <FrozenBanner />
          <ButtonLink href="/uploads" variant="primary" icon="paperclip" className="w-full sm:w-auto sm:justify-self-start">Upload your proof</ButtonLink>
        </>
      )}

      {!s.claimed && !s.frozen && (
        <>
          <p className="notice">This page was made from registration papers a member uploaded. It only shows what was on the papers.</p>
          <Card className="grid gap-3">
            <h2>Is this your business?</h2>
            <form action={claimPage} className="grid gap-3" {...trackAttrs("claim_started", { kind: "page" })}>
              <input type="hidden" name="profile" value={c.profile.id} /><input type="hidden" name="back" value={here} />
              <fieldset className="grid gap-2">
                <legend className="text-[15px] text-muted">Pick one way to show it. Most take a minute.</legend>
                {METHODS.map(([v, label, help], i) => (
                  <label key={v} className="flex min-h-14 cursor-pointer items-start gap-3 rounded-[14px] border-[1.5px] border-line bg-card px-3.5 py-3 has-[:checked]:border-teal has-[:checked]:bg-teal-soft">
                    <input type="radio" name="method" value={v} defaultChecked={i === 0} className="mt-0.5 h-5 w-5 accent-teal" />
                    <span className="grid"><span className="font-semibold">{label}</span><span className="text-[14.5px] text-muted">{help}</span></span>
                  </label>
                ))}
              </fieldset>
              <Button type="submit" variant="primary" className="w-full sm:w-auto sm:justify-self-start">Claim this page</Button>
            </form>
          </Card>
        </>
      )}

      {!s.frozen && (
        <section aria-labelledby="ask-h" className="grid gap-2">
          <h2 id="ask-h">{s.claimed ? "Ask to be added" : "When someone else already claimed it"}</h2>
          {mine ? (
            <Card className="grid gap-3" role="status">
              <p className="font-semibold">Request sent{mine.asked_as ? ` to join as ${mine.asked_as.toLowerCase()}` : ""}.</p>
              <p className="text-[15px]">The page&rsquo;s owners see it in Needs you. You get a notice when they answer.</p>
              <form action={cancelJoinRequest}>
                <input type="hidden" name="page" value={c.profile.id} /><input type="hidden" name="back" value={here} />
                <Button type="submit" variant="secondary" className="w-full sm:w-auto">Take back my request</Button>
              </form>
            </Card>
          ) : (
          <Card className="grid gap-3">
            <p className="text-[15px]">The page&rsquo;s owners get 3 days to answer. No answer goes to HorseGPT staff with your proof. Silence never hands a page over.</p>
            <form action={requestAccess} className="grid gap-3">
              <input type="hidden" name="page_kind" value="profile" /><input type="hidden" name="page" value={c.profile.id} /><input type="hidden" name="back" value={here} />
              <div className="field">
                <label htmlFor="role">What are you to {name}?</label>
                <select id="role" name="role" defaultValue="manager" className="input min-h-14 md:min-h-12">
                  {PAGE_ROLES.map((r) => <option key={r} value={r}>{roleName(r)}</option>)}
                </select>
              </div>
              <div className="field">
                <label htmlFor="message">Message <span className="font-normal text-muted">optional, the owners see it</span></label>
                <input id="message" name="message" maxLength={300} className="input min-h-14 md:min-h-12" />
              </div>
              <Button type="submit" variant={s.claimed ? "primary" : "secondary"} className="w-full sm:w-auto sm:justify-self-start">Ask to be added</Button>
            </form>
          </Card>
          )}
        </section>
      )}
      <p className="text-[14.5px] text-muted">If two people say they own this page, it is put under review: nothing can be added, removed or sold until proof settles it. A court order or registry record decides.</p>
    </SubPage>
  );
}
