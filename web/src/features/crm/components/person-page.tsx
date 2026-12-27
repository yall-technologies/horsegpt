import { notFound } from "next/navigation";
import { Part } from "@core/desk/bits";
import { isId } from "@core/desk/form";
import { keptRow, memberNow } from "../data/person";
import { nameShown } from "../domain/person";
import { ContactCard } from "./contact-card";
import { CrmFrame } from "./crm-frame";
import { BackPart, DropPart } from "./drop-part";
import { EditPersonForm } from "./edit-person-form";
import { MergePart } from "./merge-part";
import { NotesPart } from "./notes-part";

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ find?: string }> };

export async function PersonPage({ params, searchParams }: Props) {
  const [{ id }, { find }] = await Promise.all([params, searchParams]);
  if (!isId(id)) notFound();
  const row = await keptRow(id);
  if (row.state === "error") return <p role="alert" className="error-box">This person didn&rsquo;t load. Reload the page to try again.</p>;
  const kept = row.rows[0];
  if (!kept) notFound();
  const now = kept.member_id ? await memberNow(kept) : null, name = nameShown(kept.member_id ? now?.name ?? null : kept.name);
  return (
    <CrmFrame asked={kept.page_id} tab="people" title={name} sub="One person on your contact list." back={{ href: `/crm?page=${kept.page_id}`, label: "Contact list" }} switcher={false}>
      {async () => (
        <>
          {kept.hidden_at && <BackPart kept={kept} />}
          <ContactCard kept={kept} now={now} />
          <NotesPart kept={kept} />
          {!kept.hidden_at && (
            <>
              <Part id="details" title="Their details"><EditPersonForm kept={kept} /></Part>
              <MergePart kept={kept} find={find?.trim() ?? ""} />
              <DropPart kept={kept} />
            </>
          )}
        </>
      )}
    </CrmFrame>
  );
}
