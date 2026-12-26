import Link from "next/link";
import { ActionForm } from "@/components/community/action-form";
import { keepNoteAction } from "../actions/keep-note";
import type { LinkNote } from "../data/links";

/** Notes that came back through a link. A person reads each one before it goes on the horse. */
export function LinkNotes({ animalId, notes }: { animalId: string; notes: (LinkNote & { when: string })[] }) {
  if (!notes.length) return null;
  return (
    <div className="grid gap-2">
      <h3 className="text-[17px]">Notes that came back</h3>
      <ul className="grid gap-3">
        {notes.map((n) => (
          <li key={n.id} className="grid gap-2 rounded-[12px] border border-line p-3">
            <p className="font-semibold long-text">{[n.from, n.clinic].filter(Boolean).join(", ")}</p>
            <p className="num text-[15px] text-muted">{n.when}. They typed their own name, so check it&apos;s who you think.</p>
            <p className="whitespace-pre-line long-text">{n.body}</p>
            {n.recordId ? <p><Link href={`/care/${animalId}?tab=vet#record-${n.recordId}`}>On the horse&apos;s record</Link></p>
              : <ActionForm action={keepNoteAction} submit="Put it on the horse" hidden={{ id: n.id, horse: animalId }} />}
          </li>
        ))}
      </ul>
    </div>
  );
}
