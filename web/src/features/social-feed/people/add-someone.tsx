import { CAP_NAME } from "../config/caps";
import { searchParties } from "../pages/page-people";
import type { PageKind, PageState, Role } from "../domain/people";
import { Button, ButtonLink, EmptyState } from "@core/ui";
import { AddSomeoneForm } from "./add-someone-form";
import { FrozenBanner } from "./people-lists";

// The whole "Add someone" screen body: a find box (plain GET form, works without JavaScript) and the invite form.
export async function AddSomeone({ pageKind, page, back, what, roles, who, state, keep, startRole }: {
  pageKind: PageKind; page: string; back: string; what: string; roles: Role[]; who: string; state: PageState; keep: Record<string, string>; startRole?: Role;
}) {
  if (state.frozen) return <FrozenBanner />;
  if (state.my_access !== "Full owner" && state.my_access !== "Can edit") {
    return (
      <EmptyState icon="lock" title="Only owners and editors can add people"
        body={<>Ask an owner of {what} to add you or the person you have in mind. You can ask from the page&rsquo;s People list.</>}>
        <ButtonLink href={back} variant="secondary">Back to {what}</ButtonLink>
      </EmptyState>
    );
  }
  const term = who.trim().slice(0, CAP_NAME);
  const found = /@/.test(term) ? { rows: [], state: "ok" as const } : await searchParties(term);
  return (
    <div className="grid gap-6">
      <form method="get" className="grid gap-2" role="search">
        {Object.entries(keep).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
        <label htmlFor="who" className="label">Who</label>
        <span id="who-hint" className="text-[14.5px] text-muted">Search a person or business, or type an email to invite someone new.</span>
        <div className="flex gap-2">
          <input id="who" name="who" defaultValue={term} maxLength={120} autoComplete="off" aria-describedby="who-hint"
            className="input min-h-14 flex-1 md:min-h-12" />
          <Button type="submit" variant="secondary" icon="search">Find</Button>
        </div>
        {found.state === "error" && <p role="alert" className="error-box">Search didn&rsquo;t work just now. You can still invite by email.</p>}
      </form>
      <AddSomeoneForm pageKind={pageKind} page={page} back={back} what={what} roles={roles} hits={found.rows} searched={term} startRole={startRole} />
    </div>
  );
}
