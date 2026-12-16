"use client";
import { useActionState, useId, useState } from "react";
import { assignAction, choreAction, doneAction, inviteAction, memberAction } from "@/app/(app)/barn/team/actions";
import { Field, Select, TextArea, TextInput } from "@/components/care/fields";
import { Note } from "@/components/riding/dialog";
import { Badge, Button } from "@/components/ui";
import { accessWords, assigneeNames, ROLES, ROLE_WORDS, roleLabel, toggleAssignee } from "@/lib/barn-team";
import { CopyField } from "./copy-field";

export type Person = { userId: string; name: string };
export type TeamRow = { memberId: string | null; userId: string; name: string; role: string; health: boolean; money: boolean; edit: boolean; all: boolean; acts: boolean };

function Switches({ role, defaults, moneyAllowed }: { role: string; defaults: { health: boolean; edit: boolean; money: boolean }; moneyAllowed: boolean }) {
  const id = useId();
  if (role === "client") return <p className="text-[15px] text-muted">Clients see only their own horses at this barn.</p>;
  return (
    <fieldset className="grid gap-1">
      <legend className="mb-1 font-semibold">What they can do</legend>
      {([["health", "See health records", defaults.health, true], ["edit", "Add and change things", defaults.edit, true], ["money", "See money (owner only)", defaults.money, moneyAllowed]] as const).map(([n, l, d, ok]) => (
        <label key={n} className="flex min-h-12 items-center gap-3">
          <input type="checkbox" name={n} defaultChecked={d} disabled={!ok} className="h-5 w-5" id={`${id}-${n}`} />{l}
        </label>
      ))}
    </fieldset>
  );
}

// Invite someone by email. The link is shown here to copy: HorseGPT does not send it for you.
export function InviteForm({ barn, owner }: { barn: string; owner: boolean }) {
  const id = useId();
  const [r, action, pending] = useActionState(inviteAction, null);
  const [role, setRole] = useState("staff");
  return (
    <form action={action} className="grid gap-4">
      <input type="hidden" name="barn" value={barn} />
      <div className="grid gap-4 md:grid-cols-2">
        <Field label="Their email" htmlFor={`${id}-email`} hint="The link only works for this email.">
          <TextInput id={`${id}-email`} name="email" type="email" required autoComplete="off" maxLength={200} aria-describedby={`${id}-email-hint`} />
        </Field>
        <Field label="Role" htmlFor={`${id}-role`} hint={ROLE_WORDS[role as keyof typeof ROLE_WORDS]?.about}>
          <Select id={`${id}-role`} name="role" value={role} onChange={(e) => setRole(e.target.value)} aria-describedby={`${id}-role-hint`}>
            {ROLES.filter((x) => owner || x !== "manager").map((x) => <option key={x} value={x}>{ROLE_WORDS[x].label}</option>)}
          </Select>
        </Field>
      </div>
      <Switches key={role} role={role} defaults={{ health: true, edit: role === "staff" || role === "trainer", money: false }} moneyAllowed={owner} />
      <div><Button type="submit" variant="primary" icon="invite" disabled={pending}>{pending ? "Making the link..." : "Make invite link"}</Button></div>
      <Note r={r} />
      {r?.ok && r.link && <CopyField label="Invite link" value={r.link} />}
    </form>
  );
}

// One person on the team: what they can do, change it, or remove them.
export function MemberCard({ m, canManage, owner, isMe }: { m: TeamRow; canManage: boolean; owner: boolean; isMe: boolean }) {
  const id = useId();
  const [r, action, pending] = useActionState(memberAction, null);
  const [open, setOpen] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const editable = canManage && m.memberId && m.role !== "owner" && !isMe && (owner || (m.role !== "manager" && !m.acts));
  return (
    <li className="grid gap-3 rounded-[16px] border border-line bg-card p-4">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="mr-1 text-[17px]">{m.name}{isMe ? " (you)" : ""}</h3>
        <Badge tone={m.role === "owner" ? "teal" : "neutral"}>{roleLabel(m.role)}</Badge>
      </div>
      <p className="text-[15px] text-muted">{accessWords({ role: m.role, can_see_health: m.health, can_see_money: m.money, can_edit: m.edit, all_horses: m.all, acts_for_owner: m.acts }).join(". ")}.</p>
      {isMe && m.memberId && m.role !== "owner" && (
        <form action={action} className="flex flex-wrap gap-2">
          <input type="hidden" name="member" value={m.memberId} />
          {!confirm ? <Button key="ask" variant="danger" size="sm" onClick={() => setConfirm(true)}>Leave this barn</Button>
            : <Button key="do" type="submit" variant="danger" size="sm" name="do" value="remove" disabled={pending}>Tap again to leave</Button>}
        </form>
      )}
      {editable && !open && (
        <div className="flex flex-wrap gap-2">
          <Button size="sm" icon="pencil" onClick={() => setOpen(true)} aria-label={`Change ${m.name}`}>Change</Button>
        </div>
      )}
      {editable && open && (
        <form action={action} className="grid gap-4 border-t border-line pt-4">
          <input type="hidden" name="member" value={m.memberId ?? ""} />
          <Field label="Role" htmlFor={`${id}-role`}>
            <Select id={`${id}-role`} name="role" defaultValue={m.role}>
              {ROLES.filter((x) => owner || x !== "manager").map((x) => <option key={x} value={x}>{ROLE_WORDS[x].label}</option>)}
            </Select>
          </Field>
          <Switches role={m.role} defaults={{ health: m.health, edit: m.edit, money: m.money }} moneyAllowed={owner} />
          <div className="flex flex-wrap gap-2">
            <Button type="submit" variant="primary" disabled={pending}>{pending ? "Saving..." : "Save changes"}</Button>
            <Button onClick={() => setOpen(false)}>Close</Button>
            {!confirm ? <Button key="ask" variant="danger" icon="trash" onClick={() => setConfirm(true)}>Remove from team</Button>
              : <Button key="do" type="submit" variant="danger" name="do" value="remove" disabled={pending}>Tap again to remove {m.name}</Button>}
          </div>
        </form>
      )}
      <Note r={r} />
    </li>
  );
}

// Add a chore for the team and say who it is for.
export function ChoreForm({ barn, people, checklists, today, me }: { barn: string; people: Person[]; checklists: { id: string; name: string }[]; today: string; me: string | null }) {
  const id = useId();
  const [r, action, pending] = useActionState(choreAction, null);
  const [who, setWho] = useState<string[]>([]);
  const [title, setTitle] = useState("");
  return (
    <form action={action} className="grid gap-4">
      <input type="hidden" name="barn" value={barn} />
      {who.map((w) => <input key={w} type="hidden" name="assignee" value={w} />)}
      {checklists.length > 0 && (
        <Field label="From a checklist (optional)" htmlFor={`${id}-cl`}>
          <Select id={`${id}-cl`} name="checklist" defaultValue="" onChange={(e) => { const c = checklists.find((x) => x.id === e.target.value); if (c && !title) setTitle(c.name); }}>
            <option value="">No checklist</option>
            {checklists.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </Select>
        </Field>
      )}
      <Field label="Chore" htmlFor={`${id}-title`} hint="For example: Evening feed, Drag the arena, Check water">
        <TextInput id={`${id}-title`} name="title" required maxLength={120} value={title} onChange={(e) => setTitle(e.target.value)} aria-describedby={`${id}-title-hint`} />
      </Field>
      <div className="grid gap-4 md:grid-cols-3">
        <Field label="Date" htmlFor={`${id}-date`}><TextInput id={`${id}-date`} name="date" type="date" required defaultValue={today} /></Field>
        <Field label="Time (optional)" htmlFor={`${id}-time`}><TextInput id={`${id}-time`} name="time" type="time" /></Field>
        <Field label="Repeats" htmlFor={`${id}-rep`}>
          <Select id={`${id}-rep`} name="repeat" defaultValue="none"><option value="none">Does not repeat</option><option value="daily">Every day</option><option value="weekly">Every week</option></Select>
        </Field>
      </div>
      <fieldset className="grid gap-1">
        <legend className="mb-1 font-semibold">Who is it for</legend>
        {people.map((p) => (
          <label key={p.userId} className="flex min-h-12 items-center gap-3">
            <input type="checkbox" checked={who.includes(p.userId)} onChange={() => setWho(toggleAssignee(who, p.userId))} className="h-5 w-5" />
            {p.name}{p.userId === me ? " (you)" : ""}
          </label>
        ))}
      </fieldset>
      <Field label="Notes (optional)" htmlFor={`${id}-notes`}><TextArea id={`${id}-notes`} name="notes" maxLength={2000} /></Field>
      <div><Button type="submit" variant="primary" icon="plus" disabled={pending}>{pending ? "Adding..." : "Add chore"}</Button></div>
      <Note r={r} />
    </form>
  );
}

export type AssignedRowData = { eventId: string; originalAt: string; title: string; when: string; horse: string | null; assignees: string[]; done: boolean };

// One assigned item: who it is for, a Done button, and a way to change who.
export function AssignedRow({ a, people, me, canAssign, mine }: { a: AssignedRowData; people: Person[]; me: string | null; canAssign: boolean; mine: boolean }) {
  const [r, action, pending] = useActionState(doneAction, null);
  const [r2, assign, pending2] = useActionState(assignAction, null);
  const [open, setOpen] = useState(false);
  const [who, setWho] = useState(a.assignees);
  const names = new Map(people.map((p) => [p.userId, p.name]));
  return (
    <li className="grid gap-2 rounded-[16px] border border-line bg-card p-4">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="mr-1 text-[17px]">{a.title}</h3>
        {a.done && <Badge tone="ok">Done</Badge>}
      </div>
      <p className="text-[15px] text-muted">{a.when}{a.horse ? ` · ${a.horse}` : ""} · For: {assigneeNames(a.assignees, names, me)}</p>
      <div className="flex flex-wrap gap-2">
        {mine && !a.done && (
          <form action={action}>
            <input type="hidden" name="event" value={a.eventId} /><input type="hidden" name="at" value={a.originalAt} />
            <Button type="submit" variant="primary" size="sm" icon="check" disabled={pending} aria-label={`Mark done: ${a.title}`}>Done</Button>
          </form>
        )}
        {canAssign && !open && <Button size="sm" icon="user" onClick={() => setOpen(true)} aria-label={`Change who it is for: ${a.title}`}>Change who</Button>}
      </div>
      {canAssign && open && (
        <form action={assign} className="grid gap-2 border-t border-line pt-3">
          <input type="hidden" name="event" value={a.eventId} />
          {who.map((w) => <input key={w} type="hidden" name="assignee" value={w} />)}
          <fieldset className="grid gap-1">
            <legend className="mb-1 font-semibold">Who is it for</legend>
            {people.map((p) => (
              <label key={p.userId} className="flex min-h-12 items-center gap-3">
                <input type="checkbox" checked={who.includes(p.userId)} onChange={() => setWho(toggleAssignee(who, p.userId))} className="h-5 w-5" />{p.name}
              </label>
            ))}
          </fieldset>
          <div className="flex gap-2"><Button type="submit" variant="primary" size="sm" disabled={pending2}>Save</Button><Button size="sm" onClick={() => setOpen(false)}>Close</Button></div>
        </form>
      )}
      <Note r={r ?? r2} />
    </li>
  );
}

