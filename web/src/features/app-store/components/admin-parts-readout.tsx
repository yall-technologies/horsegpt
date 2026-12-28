import { FIELD_KIND_WORDS, TOTAL_WORDS } from "../domain/admin-words";
import type { Block } from "../domain/blocks";

const ID = /[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/g;

function Lines({ items }: { items: readonly string[] }) {
  return <ul className="list-disc pl-5">{items.map((item, i) => <li key={i}>{item}</li>)}</ul>;
}

function Part({ block, fields }: { block: Block; fields: ReadonlyMap<string, string> }) {
  switch (block.type) {
    case "words": return <><p className="font-semibold">Words</p><p className="whitespace-pre-wrap">{block.text}</p></>;
    case "field": return (
      <>
        <p className="font-semibold">Box to fill in: <span>{block.label}</span></p>
        <p>{FIELD_KIND_WORDS[block.kind] ?? block.kind}</p>
        {block.required && <p>Must be filled in</p>}
        {block.unit && <p><span>Measured in</span> <span>{block.unit}</span></p>}
        {block.hint && <p><span>Hint:</span> <span>{block.hint}</span></p>}
        {block.options && <><p>Choices:</p><Lines items={block.options} /></>}
      </>
    );
    case "checklist": return <><p className="font-semibold">Checklist: <span>{block.label}</span></p><Lines items={block.items} /></>;
    case "total": return (
      <>
        <p className="font-semibold">Total: <span>{block.label}</span></p>
        <p><span>{TOTAL_WORDS[block.how]}</span> <span>{block.how !== "count" && block.field ? fields.get(block.field) : ""}</span></p>
      </>
    );
    case "link": return (
      <>
        <p className="font-semibold">Link: <span>{block.label}</span></p>
        <p><span>Opens the screen at</span> <span>{block.to.replace(ID, "(one record)")}</span></p>
      </>
    );
    case "history": return <p className="font-semibold">List of saved entries</p>;
    default: return <p className="font-semibold">A part this screen can&rsquo;t read. Send it back.</p>;
  }
}

/** Every part of a made app written out, so staff can judge it without opening it. */
export function AdminPartsReadout({ blocks }: { blocks: readonly Block[] }) {
  const fields = new Map(blocks.flatMap((b) => (b.type === "field" ? [[b.key, b.label] as const] : [])));
  return (
    <ol className="long-text grid gap-2">
      {blocks.map((block, i) => <li key={i} className="rounded-[12px] border border-line bg-side p-3"><Part block={block} fields={fields} /></li>)}
    </ol>
  );
}
