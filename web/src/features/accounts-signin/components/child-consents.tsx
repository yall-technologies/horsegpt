import { CONSENT_WORDS, type Consent } from "../domain/account-care";

const day = (s: string) => new Date(s).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });

/** What the parent agreed to for one child, with dates. */
export function ChildConsents({ rows }: { rows: Consent[] }) {
  if (rows.length === 0) return null;
  return (
    <details>
      <summary className="flex min-h-12 cursor-pointer items-center font-semibold">What you agreed to</summary>
      <ul className="grid gap-1.5 pt-1">
        {rows.map((c) => (
          <li key={`${c.purpose}-${c.given_at}`} className="flex flex-wrap gap-x-3">
            <span>{CONSENT_WORDS[c.purpose] ?? c.purpose}</span>
            <span className="text-[15px] text-muted"><span>Yes on</span> <span className="tabular-nums">{day(c.given_at)}</span>{c.withdrawn_at && <>, <span>taken back</span> <span className="tabular-nums">{day(c.withdrawn_at)}</span></>}</span>
          </li>
        ))}
      </ul>
    </details>
  );
}
