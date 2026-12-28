import type { Metadata } from "next";
import { EmptyState, ErrorState, PageHeader } from "@core/ui";
import { myHiddenItems } from "../server/fair-decisions";
import { NotOnYet } from "./bits";
import { MyHiddenItem } from "./my-hidden-item";

export const myHiddenMetadata: Metadata = { title: "Hidden by staff" };

export async function MyHidden() {
  const items = await myHiddenItems();
  return (
    <>
      <PageHeader title="Hidden by staff" sub="Things of yours that staff hid from other members. We never say who reported them." />
      {items.state === "error" ? <ErrorState title="This page didn't load" body="Reload the page to try again." />
        : items.state === "missing" ? <NotOnYet what="This page" body="Email support@horsegpt.com if you have a question about something that was hidden." />
        : items.rows.length === 0 ? <EmptyState icon="shield" title="Nothing of yours is hidden" body="If staff ever hide something you posted, it shows here with the reason." />
        : <ul className="grid gap-3">{items.rows.map((i) => <li key={i.report_id}><MyHiddenItem item={i} /></li>)}</ul>}
    </>
  );
}
