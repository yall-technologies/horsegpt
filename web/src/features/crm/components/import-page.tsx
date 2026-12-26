import { liveNumbers } from "@core/policy/live";
import { CrmFrame } from "./crm-frame";
import { ImportBox } from "./import-box";

export async function ImportPage({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  const query = await searchParams;
  return (
    <CrmFrame asked={query.page} tab="import" title="Bring in a list" sub="From a spreadsheet or your phone's contacts saved as a .csv file." needs="bringIn">
      {async (page) => {
        const { crm_import_rows: most } = await liveNumbers(["crm_import_rows"]);
        return (
          <>
            <p>Each person needs a name and a phone or email. Headings can be name, phone, email, tags and notes, in any order. With no headings, use that order. Only the first tag on a row is kept. Up to {most.toLocaleString("en-US")} rows at a time.</p>
            <ImportBox page={page.id} most={most} />
          </>
        );
      }}
    </CrmFrame>
  );
}
