import { longDate } from "@/lib/care-dates";
import type { ListSource } from "../domain/lists";

/** Where a number comes from, with a link and the day Admin checked it. */
export function SourceLinks({ sources }: { sources: ListSource[] }) {
  return sources.map((s, i) => (
    <span key={s.label}>{i > 0 && "; "}{s.url ? <a href={s.url} target="_blank" rel="noopener noreferrer">{s.label}</a> : s.label}{s.checkedOn && ` (checked ${longDate(s.checkedOn)})`}</span>
  ));
}
