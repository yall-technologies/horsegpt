import Link from "next/link";
import { getMe, supabaseServer } from "@core/supabase/server";
import { claimRegistryPage, decideRegistryClaim, leaveRegistryPage, withdrawRegistryClaim } from "@/lib/data/registry-claims";
import { CLAIM_MESSAGES, HORSE_CLAIM_ROLES, roleWord, type ClaimKind } from "@/lib/registry-claims-core";
import { TrackOnView, trackAttrs } from "@features/admin-support";
import { Badge } from "@core/ui/badge";
import { Button } from "@core/ui/button";
import { Card } from "@core/ui/card";
import { Icon } from "@core/ui/icons";
import { WrongButton } from "@/components/community/wrong-sheet";

type Member = { name: string; role: string; is_me: boolean; link_id: string | null };
type Pending = { id: string; name: string; role: string; proof: string | null; note: string | null; at: string };
export type ClaimState = { members: Member[]; my_claim_id: string | null; my_claim_status: string | null; my_role: string | null; can_decide: boolean; pending: Pending[] };

/** Who holds this page (no contact details ever). Null when claims aren't switched on yet. */
export async function claimState(kind: ClaimKind, slug: string): Promise<ClaimState | null> {
  try {
    const sb = await supabaseServer();
    const { data, error } = await sb.rpc("registry_page_state", { p_kind: kind, p_slug: slug });
    if (error) return null;
    const r = (Array.isArray(data) ? data[0] : data) as ClaimState | undefined;
    return r ? { ...r, members: r.members ?? [], pending: r.pending ?? [] } : null;
  } catch {
    return null;
  }
}

export function ClaimBadge({ state }: { state: ClaimState | null }) {
  return state?.members.length ? <Badge tone="ok">Claimed</Badge> : <Badge tone="warn">Unclaimed</Badge>;
}

const Hidden = ({ kind, slug }: { kind: ClaimKind; slug: string }) => (<><input type="hidden" name="kind" value={kind} /><input type="hidden" name="slug" value={slug} /></>);

export async function ClaimPanel({ kind, slug, name, state, msg, wrong }: {
  kind: ClaimKind; slug: string; name: string; state: ClaimState | null; msg?: string; wrong: React.ComponentProps<typeof WrongButton>["target"];
}) {
  const me = await getMe();
  const m = msg ? CLAIM_MESSAGES[msg] : undefined;
  const members = state?.members ?? [];
  const mine = members.find((x) => x.is_me);
  const waiting = state?.my_claim_status === "pending";
  const personTaken = kind === "person" && members.length > 0 && !mine;
  const what = kind === "person" ? "page" : "horse";

  return (
    <Card tone="cream" className="grid gap-3" id="claim">
      {m && <p role="status" className={`rounded-[12px] border px-3 py-2 font-semibold ${m.tone === "bad" ? "border-red-300 bg-red-50" : m.tone === "warn" ? "border-amber-300 bg-amber-50" : "border-teal/40 bg-white"}`}>{m.text}</p>}
      {m && (mine || waiting) && <TrackOnView event="claim_finished" once={`claim:${kind}:${slug}`} props={{ kind, outcome: mine ? "linked" : "waiting" }} />}
      {members.length ? (
        <div className="grid gap-1">
          <p className="flex items-start gap-2"><Icon name="shield" className="mt-0.5 shrink-0 text-teal" />
            <span><strong>Claimed on HorseGPT.</strong> {kind === "person" ? "This person has linked this page to their account." : "Linked to these members:"}</span></p>
          {kind === "horse" && (
            <ul className="ml-7 grid gap-1">
              {members.map((x, i) => <li key={i}>{x.name} · {roleWord(x.role)}{x.is_me ? " (you)" : ""}</li>)}
            </ul>
          )}
          <p className="ml-7 text-[14.5px] text-muted">Facts on this page still come from public results and registries. Contact details are never shown.</p>
        </div>
      ) : (
        <p className="flex items-start gap-2"><Icon name="shield" className="mt-0.5 shrink-0 text-teal" />
          <span><strong>Nobody has claimed this {what}.</strong> Everything here is public record. No contact details are shown.</span></p>
      )}

      {mine ? (
        <form action={leaveRegistryPage} className="flex flex-wrap items-center gap-3">
          <Hidden kind={kind} slug={slug} /><input type="hidden" name="link" value={mine.link_id ?? ""} />
          <span className="font-semibold">{mine.role === "self" ? "This page is linked to you." : <>You&apos;re linked here as {roleWord(mine.role).toLowerCase()}.</>}</span>
          <Button type="submit" variant="ghost" size="sm">Take me off this page</Button>
        </form>
      ) : waiting ? (
        <form action={withdrawRegistryClaim} className="flex flex-wrap items-center gap-3">
          <Hidden kind={kind} slug={slug} /><input type="hidden" name="claim" value={state?.my_claim_id ?? ""} />
          <span className="font-semibold">Your claim is waiting for a review.</span>
          <Button type="submit" variant="ghost" size="sm">Take back my claim</Button>
        </form>
      ) : !me ? (
        <p><Link href={`/sign-in?next=${encodeURIComponent(`/${kind}/${slug}`)}`} className="font-semibold underline">Sign in</Link> to claim this {what}.</p>
      ) : (
        <form action={claimRegistryPage} className="grid gap-3" {...trackAttrs("claim_started", { kind })}>
          <Hidden kind={kind} slug={slug} />
          <p className="text-[16px]">
            {kind === "person" ? <>Is this you? Claim it with your confirmed phone. </> : <>Is this your horse? Claim it with your confirmed phone. </>}
            If your phone or email matches what the records hold{kind === "horse" ? ", or you already hold the owner's or breeder's page," : ""} it links to you right away. If not, a person checks it, usually within a day.
            {personTaken ? " Someone already holds this page, so your claim goes to a person to sort out." : ""}
          </p>
          {kind === "horse" && (
            <fieldset className="grid gap-1">
              <legend className="font-semibold">How are you tied to {name}?</legend>
              {HORSE_CLAIM_ROLES.map(([r, l], i) => (
                <label key={r} className="flex min-h-11 items-center gap-2"><input type="radio" name="role" value={r} defaultChecked={i === 0} />{l}</label>
              ))}
            </fieldset>
          )}
          <label className="grid gap-1"><span className="font-semibold">Anything that helps us check (optional)</span>
            <textarea name="note" maxLength={500} rows={2} className="input" placeholder={kind === "person" ? "For example: hometown, horses you ran, association number" : "For example: registration number, where you bought it"} /></label>
          <Button type="submit" variant="primary" className="w-full sm:w-auto sm:justify-self-start">{kind === "person" ? "Claim this page" : "Claim this horse"}</Button>
        </form>
      )}

      {state?.can_decide && state.pending.length > 0 && (
        <div className="grid gap-2 border-t border-line pt-3">
          <h3 className="text-[17px]">Waiting for your yes</h3>
          {state.pending.map((p) => (
            <form key={p.id} action={decideRegistryClaim} className="grid gap-2 rounded-[12px] border border-line bg-white p-3">
              <Hidden kind={kind} slug={slug} /><input type="hidden" name="claim" value={p.id} />
              <p><strong>{p.name}</strong> · {roleWord(p.role)}</p>
              {p.proof && <p className="text-[14.5px] text-muted">{p.proof}</p>}
              {p.note && <p className="text-[14.5px]">&ldquo;{p.note}&rdquo;</p>}
              <div className="flex flex-wrap gap-2">
                <Button type="submit" name="decision" value="approve" variant="primary" size="sm">Yes, add them</Button>
                <Button type="submit" name="decision" value="reject" variant="secondary" size="sm">No</Button>
              </div>
            </form>
          ))}
        </div>
      )}

      <div className="flex flex-wrap gap-x-4">
        <WrongButton label="Something here is wrong" target={wrong} />
      </div>
    </Card>
  );
}
