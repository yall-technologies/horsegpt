const noteClass = "rounded-[12px] border border-gold-line bg-gold-soft px-4 py-3";

/** What the office must know before paying a class: it changed since it was worked out, or someone in it has no run. */
export function ClassNotes({ stale, noRuns }: { stale: boolean; noRuns: string[] }) {
  return (
    <>
      {stale && <p role="note" className={`${noteClass} font-semibold`}>Something changed after this class was worked out. Work out placings again. Nobody can be paid from it until you do.</p>}
      {noRuns.length > 0 && (
        <div role="note" className={noteClass}>
          <p className="font-semibold">No run found for these entries, so they are not placed:</p>
          <ul className="list-disc pl-5">{noRuns.map((x, i) => <li key={`${x}-${i}`}>{x}</li>)}</ul>
        </div>
      )}
    </>
  );
}
