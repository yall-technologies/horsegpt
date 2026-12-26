import { Badge, Button, EmptyState } from "@core/ui";
import { amountWords } from "@/lib/unit-words";
import { Field, TextInput } from "@/components/care/fields";
import { barnView, type Asked } from "../data/barn";
import { ask } from "../data/call";
import { BarnFrame } from "./barn-frame";
import { Row, Rows } from "./panel";

type Hit = { kind: string; id: string; name: string; more: string | null };
/** Where each kind of thing opens. */
const HREF: Record<string, (id: string) => string> = {
  horse: (id) => `/barn/horses/${id}`, area: (id) => `/barn/places/${id}`, pin: () => "/barn/emergency", stock: () => "/barn/stock", tool: () => "/barn/machines", repair: () => "/barn/repairs", person: () => "/barn/team", chore: () => "/barn/team?tab=chores",
};
const WORDS: Record<string, string> = { horse: "Horse", area: "Area", pin: "Marked spot", stock: "Stock", tool: "Tool", repair: "Repair", person: "Person", chore: "Chore" };

export async function FindPage({ searchParams }: { searchParams: Asked }) {
  const view = await barnView(searchParams);
  const words = (view.sp.q ?? "").trim();
  const hits = view.barn && words ? (await ask<Hit>("barn_find", { p_barn: view.barn.barn_id, p_words: words })).rows : [];
  return (
    <BarnFrame view={view} screen="find">
      <div className="grid gap-4">
        <form action="/barn/find" className="flex flex-wrap items-end gap-2">
          <Field label="What are you looking for" htmlFor="find-q" className="min-w-0 flex-1 basis-60"><TextInput id="find-q" name="q" type="search" defaultValue={words} /></Field>
          <Button type="submit" variant="primary" icon="search" className="max-md:w-full">Search</Button>
        </form>
        {hits.length > 0 ? <Rows label="What was found">{hits.map((h) => <Row key={`${h.kind}${h.id}`} title={<a href={(HREF[h.kind] ?? (() => "/barn"))(h.id)}>{h.name}</a>} more={h.kind === "stock" && h.more ? amountWords(h.more) : h.more} side={<Badge>{WORDS[h.kind] ?? h.kind}</Badge>} />)}</Rows>
          : words && <EmptyState icon="search" title="Nothing by that name" body="Try fewer letters, or another word for it." />}
      </div>
    </BarnFrame>
  );
}
