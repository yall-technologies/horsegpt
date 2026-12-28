import { DeskForm } from "@core/desk/desk-form";
import { TickField } from "@core/desk/fields";
import { addParts } from "../actions/add-parts";
import type { OldPage } from "../domain/read-html";
import type { Site } from "../domain/site";

/** A phone or email found there may be somebody else's, so it starts without a tick. */
const Contact = ({ name, value, label }: { name: "phone" | "email"; value: string; label: string }) => (
  <div className="rounded-[16px] border border-line bg-card p-4">
    <input type="hidden" name={name} value={value} />
    <TickField name={`take_${name}`} label={<>{label}: <strong className="long-text">{value}</strong></>} />
  </div>
);

/** The words found on an old page, each with a tick, before any of them are saved. */
export const FoundParts = ({ site, from, page }: { site: Site; from: string; page: OldPage }) => (
  <section aria-label="Words found" className="grid grid-cols-[minmax(0,1fr)] gap-3">
    <h3 role="status" className="text-lg font-bold">{page.parts.length === 1 ? "1 part" : `${page.parts.length} parts`} found on {from}</h3>
    <DeskForm action={addParts} submit="Add the ticked parts" keep hidden={{ slug: site.slug }}>
      {page.phone && !site.phone && <Contact name="phone" value={page.phone} label="Show this phone number on my website" />}
      {page.email && !site.email && <Contact name="email" value={page.email} label="Show this email on my website" />}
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
