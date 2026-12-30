import type { Metadata } from "next";
import Link from "next/link";
import { Button, Card, ConfirmButton, EmptyState, ErrorState, PageHeader } from "@core/ui";
import { buttonClass } from "@core/ui/button";
import { addHelper } from "../actions/add-helper";
import { removeHelper } from "../actions/remove-helper";
import type { Helper } from "../domain/account-care";
import { myHelpers } from "../services/my-helpers";
import { CareForm } from "./care-form";

export const helpersMetadata: Metadata = { title: "Page helpers" };

/** People who may run a member's pages, and the members they help themselves. */
export async function HelpersPage() {
  const { rows, state } = await myHelpers();
  const helpers = rows.filter((r) => r.helps_me);
  const helping = rows.filter((r) => !r.helps_me);
  return (
    <div className="max-w-3xl">
      <p className="mb-2"><Link href="/settings" className="inline-flex min-h-12 items-center">Back to settings</Link></p>
      <PageHeader title="Page helpers" sub="Somebody you trust to run all your pages for you, such as a barn manager or a family member." />
      {state !== "ok" ? <ErrorState title="Your helpers didn't load" body="Reload the page to try again." /> : (
        <div className="grid gap-8">
          <section aria-labelledby="h-mine" className="grid gap-3">
            <h2 id="h-mine">Your helpers</h2>
            {helpers.length === 0 ? <EmptyState icon="user" title="No helpers yet" body="Add one below. You can take them off any time." />
              : <ul className="grid gap-2">{helpers.map((h) => <Person key={h.person} h={h} />)}</ul>}
          </section>
          <section aria-labelledby="h-add" className="grid gap-3">
            <h2 id="h-add">Add a helper</h2>
            <Card>
              <CareForm action={addHelper}>
                <div className="field"><label htmlFor="handle">Their HorseGPT name or profile link</label>
                  <input id="handle" name="handle" required autoComplete="off" autoCapitalize="none" className="input" aria-describedby="handle-hint" />
                  <p id="handle-hint" className="hint">They can change your pages and delete them. On a business page they also see its clients, jobs, prices and visit notes. They can&rsquo;t see your messages, your wallet or your own horses&rsquo; health records.</p></div>
                <Button type="submit" variant="primary" className="w-full sm:w-auto sm:justify-self-start">Add helper</Button>
              </CareForm>
            </Card>
          </section>
          {helping.length > 0 && (
            <section aria-labelledby="h-helping" className="grid gap-3">
              <h2 id="h-helping">Members you help</h2>
              <ul className="grid gap-2">{helping.map((h) => <Person key={h.person} h={h} />)}</ul>
            </section>
          )}
        </div>
      )}
    </div>
  );
}

function Person({ h }: { h: Helper }) {
  const words = h.helps_me ? { label: "Take off", confirm: "Tap again to take them off" } : { label: "Stop helping", confirm: "Tap again to stop helping" };
  return (
    <li className="flex min-h-14 flex-wrap items-center gap-3 rounded-[14px] border border-line bg-card px-4 py-3">
      <div className="min-w-0 flex-1">
        {h.handle ? <Link href={`/members/${h.handle}`} className="inline-flex min-h-12 items-center font-semibold underline">{h.name}</Link> : <span className="font-semibold">{h.name}</span>}
        {h.pages.length > 0 && <ul className="flex flex-wrap gap-x-4">{h.pages.map((p) => <li key={p.slug}><Link href={`/profiles/${p.slug}/edit`} className="inline-flex min-h-12 items-center"><span>Edit</span>&nbsp;<span>{p.name}</span></Link></li>)}</ul>}
      </div>
      <CareForm action={removeHelper} fields={{ person: h.person, helps_me: h.helps_me ? "yes" : "no" }}>
        <ConfirmButton label={words.label} confirmLabel={words.confirm} className={buttonClass("secondary", "md")} aria={`${words.label} ${h.name}`} />
      </CareForm>
    </li>
  );
}
