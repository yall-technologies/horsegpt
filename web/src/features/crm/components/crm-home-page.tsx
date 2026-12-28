import { Part } from "@core/desk/bits";
import { buttonClass } from "@core/ui/button";
import { board } from "../data/list";
import { readFilters, type ListQuery } from "../domain/filters";
import { BoardNumbers } from "./board-numbers";
import { CrmFrame } from "./crm-frame";
import { ListFilters } from "./list-filters";
import { PeopleList } from "./people-list";

export async function CrmHomePage({ searchParams }: { searchParams: Promise<ListQuery> }) {
  const query = await searchParams, f = readFilters(query);
  return (
    <CrmFrame asked={query.page} tab="people" title="Contact list" sub="Your customers, followers who share their contact, notes and follow-ups.">
      {async (page, on) => {
        const b = await board(page.id);
        return (
          <>
            {b ? <BoardNumbers b={b} page={page.id} /> : <p role="alert" className="error-box">Your numbers didn&rsquo;t load. Reload the page to try again.</p>}
            <ListFilters page={page.id} f={f} tags={b?.tags ?? []} off={b?.off ?? 0} />
            <Part id="people" title="People" action={on.download ? <a href={`/crm/file?page=${page.id}`} download className={buttonClass("secondary", "sm")}>Download as a spreadsheet</a> : undefined}>
              <PeopleList page={page.id} f={f} />
            </Part>
          </>
        );
      }}
    </CrmFrame>
  );
}
