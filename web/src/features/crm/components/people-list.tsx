import { Rows } from "@core/desk/bits";
import { Listing } from "@core/desk/listing";
import { ButtonLink } from "@core/ui/button";
import { liveNumbers } from "@core/policy/live";
import { listScreen } from "../data/list";
import { listHref, readFilters, type Filters } from "../domain/filters";
import { ListPager } from "./list-pager";
import { PersonRow } from "./person-row";

export async function PeopleList({ page, f }: { page: string; f: Filters }) {
  const { crm_rows_shown: shown } = await liveNumbers(["crm_rows_shown"]);
  const list = await listScreen(page, f, shown);
  const narrowed = Boolean(f.q || f.stage || f.tag || f.due), total = list.rows[0]?.total ?? 0;
  if (list.state === "ok" && !list.rows.length && (narrowed || f.n > 1)) {
    return <div className="grid justify-items-start gap-3"><p>{narrowed ? "Nobody matches that." : "Nobody is on this screen of the list."}</p><ButtonLink href={listHref(page, readFilters({}))} size="sm">Show everyone</ButtonLink></div>;
  }
  return (
    <Listing state={list.state} count={list.rows.length} what="Your list" icon="profiles" empty="Nobody on your list yet" hint="This holds your customers and followers who share their contact. Add your first person to start." action={{ label: "Add a person", href: `/crm/new?page=${page}` }}>
      <Rows label="People">{list.rows.map((p) => <PersonRow key={p.id ?? p.member_id} p={p} page={page} />)}</Rows>
      <ListPager page={page} f={f} shown={shown} total={total} />
    </Listing>
  );
}
