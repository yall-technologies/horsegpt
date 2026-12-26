import { DeskForm } from "@core/desk/desk-form";
import { TickField } from "@core/desk/fields";
import { addParts } from "../actions/add-parts";
import type { OldPage } from "../domain/read-html";

/** The words found on an old page, each with a tick, before any of them are saved. */
export const FoundParts = ({ slug, from, page }: { slug: string; from: string; page: OldPage }) => (
  <section aria-label="Words found" className="grid grid-cols-[minmax(0,1fr)] gap-3">
    <h3 role="status" className="text-lg font-bold">{page.parts.length === 1 ? "1 part" : `${page.parts.length} parts`} found on {from}</h3>
    <DeskForm action={addParts} submit="Add the ticked parts" keep hidden={{ slug, phone: page.phone ?? undefined, email: page.email ?? undefined }}>
      {page.parts.map((p, i) => (
        <div key={i} className="rounded-[16px] border border-line bg-card p-4">
          <input type="hidden" name="block_title" value={p.title} />
          <input type="hidden" name="block_body" value={p.body} />
          <TickField name="pick" value={String(i)} on label={<strong className="long-text">{p.title || "Words with no heading"}</strong>} />
          <p className="long-text max-h-60 overflow-y-auto whitespace-pre-line" tabIndex={0} role="group" aria-label={`Words of ${p.title || "this part"}`}>{p.body}</p>
        </div>
      ))}
    </DeskForm>
  </section>
);
