import type { WebFind } from "../domain/web-finds";

export function WebFindList({ finds }: { finds: WebFind[] }) {
  if (finds.length === 0) return <p className="mt-2 text-[15px] text-muted">No facts from the web are saved yet.</p>;
  return (
    <>
      <p className="mt-2 text-[15px] text-muted">The newest facts the AI saved while answering. Each one names its page. No person has checked them.</p>
      <ul className="mt-2 grid gap-2">
        {finds.map((f) => (
          <li key={f.id} className="rounded-[12px] border border-line p-3">
            <p className="font-semibold">{f.about}</p>
            <p className="mt-1">{f.says}</p>
            <a className="mt-1 inline-block text-[14px]" href={f.url} rel="noreferrer noopener" target="_blank">{f.site}</a>
          </li>
        ))}
      </ul>
    </>
  );
}
