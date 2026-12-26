"use client";
import { Badge, ConfirmButton, Icon, buttonClass } from "@core/ui";
import { fmtDay } from "@/lib/care-dates";
import { removeMilestone } from "../actions/remove-milestone";
import type { Milestone } from "../domain/milestone";
import { MilestoneForm } from "./milestone-form";

type Props = { animalId: string; milestones: Milestone[]; kinds: string[]; today: string; canEdit: boolean };

// Pinned milestones show to everyone. People who can edit also see the rest here, to change or remove them.
export function MilestoneList({ animalId, milestones, kinds, today, canEdit }: Props) {
  const rows = canEdit ? [...milestones].sort((a, b) => Number(b.pinned) - Number(a.pinned)) : milestones.filter((m) => m.pinned);
  if (!rows.length) return null;
  return (
    <ul className="divide-y divide-line rounded-[16px] border border-line bg-card" data-testid="milestones">
      {rows.map((m) => (
        <li key={m.id} className="grid gap-1 px-4 py-3">
          <p className="flex flex-wrap items-center gap-2 font-semibold"><span className="long-text">{m.title}</span>{m.pinned && <Badge tone="ok"><Icon name="pin" size={14} />Pinned</Badge>}</p>
          <p className="text-[15px] text-muted">{fmtDay(m.day)} · {m.kind}</p>
          {m.note && <p className="long-text whitespace-pre-wrap">{m.note}</p>}
          {canEdit && (
            <details>
              <summary className="flex min-h-12 cursor-pointer items-center font-semibold" aria-label={`Change ${m.title}`}>Change</summary>
              <MilestoneForm animalId={animalId} kinds={kinds} today={today} milestone={m} />
              <form action={removeMilestone} className="px-4 pb-3"><input type="hidden" name="id" value={m.id} /><ConfirmButton className={buttonClass("secondary")} label="Remove" confirmLabel="Tap again to remove" aria={`Remove ${m.title}`} /></form>
            </details>
          )}
        </li>
      ))}
    </ul>
  );
}
