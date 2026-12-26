import type { Metadata } from "next";
import Link from "next/link";
import { Badge, Button, Card, ConfirmButton, EmptyState, ErrorState, PageHeader } from "@core/ui";
import { buttonClass } from "@core/ui/button";
import { appSwitch } from "@core/switches/app-switch";
import { askParent } from "../actions/ask-parent";
import { endParentLink } from "../actions/end-parent-link";
import type { ParentLink } from "../domain/parent-links";
import { amIUnder18 } from "../services/am-i-under-18";
import { myParentLinks } from "../services/my-parent-links";
import { CareForm } from "./care-form";

export const myParentMetadata: Metadata = { title: "Your parent or guardian" };
const STATE = { asked: "Waiting for their yes", checking: "Our team is checking", linked: "Connected" } as const;

/** A teen's side: who their parent is here, and asking one to connect. */
export async function MyParentPage() {
  const [{ rows, state }, young, open] = await Promise.all([myParentLinks(), amIUnder18(), appSwitch("parent_links")]);
  const parents = rows.filter((r) => !r.i_am_parent);
  return (
    <div className="max-w-3xl">
      <p className="mb-2"><Link href="/settings" className="inline-flex min-h-12 items-center">Back to settings</Link></p>
      <PageHeader title="Your parent or guardian" sub="A connected parent can see your messages, who you follow, and what you do here." />
      {!young ? <EmptyState icon="user" title="This page is for riders under 18" body="To see a teen or a child you look after, open My kids." action={{ label: "My kids", href: "/parent" }} />
        : state !== "ok" ? <ErrorState title="This didn't load" body="Reload the page to try again." /> : (
        <div className="grid gap-8">
          <section aria-labelledby="h-parents" className="grid gap-3">
            <h2 id="h-parents">Connected to you</h2>
            {parents.length === 0 ? <p className="text-muted">Nobody yet. It&rsquo;s a good idea to connect a parent if you&rsquo;re under 18.</p>
              : <ul className="grid gap-2">{parents.map((p) => <Parent key={p.id} p={p} />)}</ul>}
          </section>
          {open && (
            <section aria-labelledby="h-ask" className="grid gap-3">
              <h2 id="h-ask">Ask a parent to connect</h2>
              <Card>
                <CareForm action={askParent}>
                  <div className="field"><label htmlFor="parent-handle">Their HorseGPT name or profile link</label>
                    <input id="parent-handle" name="handle" required autoComplete="off" autoCapitalize="none" className="input" aria-describedby="parent-hint" />
                    <p id="parent-hint" className="hint">They need their own account first. They say yes, then our team checks before anything opens.</p></div>
                  <div className="field"><label htmlFor="parent-who">They are my</label>
                    <select id="parent-who" name="who" className="input"><option value="parent">Parent</option><option value="guardian">Legal guardian</option></select></div>
                  <Button type="submit" variant="primary" className="w-full sm:w-auto sm:justify-self-start">Ask them</Button>
                </CareForm>
                <p className="mt-3"><Link href="/invite" className="inline-flex min-h-12 items-center">They&rsquo;re not here yet. Invite them.</Link></p>
              </Card>
            </section>
          )}
        </div>
      )}
    </div>
  );
}

function Parent({ p }: { p: ParentLink }) {
  return (
    <li className="flex min-h-14 flex-wrap items-center gap-3 rounded-[14px] border border-line bg-card px-4 py-3">
      <span className="min-w-[8rem] flex-1 font-semibold">{p.name}</span>
      <Badge tone={p.state === "linked" ? "ok" : "gold"}>{STATE[p.state]}</Badge>
      {p.state === "linked" ? <Link href="/support/new?topic=safety" className="inline-flex min-h-12 items-center">Something wrong? Tell our team</Link> : (
        <CareForm action={endParentLink} fields={{ id: p.id, side: "teen" }}>
          <ConfirmButton label="Take back" confirmLabel="Tap again to take it back" className={buttonClass("secondary", "md")} aria={`Take back ${p.name}`} />
        </CareForm>)}
    </li>
  );
}
