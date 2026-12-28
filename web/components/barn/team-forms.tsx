"use client";
import { type ReactNode, useActionState, useId, useState, useTransition } from "react";
import { assignAction, choreAction, choreEditAction, claimAction, doneAction, inviteAction, memberAction, skipOnceAction, type Result } from "@/app/(app)/barn/team/actions";
import { Field, Select, TextArea, TextInput } from "@/components/care/fields";
import { Note } from "@/components/riding/dialog";
import { Badge, Button } from "@core/ui";
import { accessWords, assigneeNames, ROLES, ROLE_WORDS, roleLabel, rolePreset, toggleAssignee } from "@/lib/barn-team";
import { DAY_NAMES } from "@/lib/barn-shared";
import { repeatWords } from "@/lib/barn-hours";
import { type DayTime, planChoice, startOf } from "@/lib/chore-edit";
import { CopyField } from "./copy-field";

export type Person = { userId: string; name: string };
export type TeamRow = { memberId: string | null; userId: string; name: string; role: string; health: boolean; money: boolean; edit: boolean; all: boolean; acts: boolean; healthAreas?: string[] };

function Switches({ role, defaults, moneyAllowed }: { role: string; defaults: { health: boolean; edit: boolean; money: boolean; hoof?: boolean }; moneyAllowed: boolean }) {
  const id = useId();
  if (role === "client") return <p className="text-[15px] text-muted">Clients see only their own horses at this barn.</p>;
  return (
    <fieldset className="grid gap-1">
      <legend className="mb-1 font-semibold">What they can do</legend>
      {([["health", "See vet and health records", defaults.health, true], ["hoof", "See farrier and hoof care records", Boolean(defaults.health || defaults.hoof), true], ["edit", "Add and change things", defaults.edit, true], ["money", "See money (owner only)", defaults.money, moneyAllowed]] as const).map(([n, l, d, ok]) => (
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
      <Switches key={role} role={role} defaults={{ ...rolePreset(role), hoof: rolePreset(role).healthAreas.includes("farrier") }} moneyAllowed={owner} />
      <div><Button type="submit" variant="primary" icon="invite" disabled={pending}>{pending ? "Making the link..." : "Make invite link"}</Button></div>
      <Note r={r} />
      {r?.ok && r.link && <CopyField label="Invite link" value={r.link} />}
    </form>
  );
}

// One person on the team: what they can do, change it, or remove them.
export function MemberCard({ m, canManage, owner, isMe, extra }: { extra?: ReactNode; m: TeamRow; canManage: boolean; owner: boolean; isMe: boolean }) {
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
      <p className="text-[15px] text-muted">{accessWords({ role: m.role, can_see_health: m.health, can_see_money: m.money, can_edit: m.edit, all_horses: m.all, acts_for_owner: m.acts, health_areas: m.healthAreas }).join(". ")}.</p>
      {extra}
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
          <Switches role={m.role} defaults={{ health: m.health, edit: m.edit, money: m.money, hoof: Boolean(m.healthAreas?.includes("farrier")) }} moneyAllowed={owner} />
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

export type AssignedRowData = { eventId: string; originalAt: string; title: string; when: string; horse: string | null; assignees: string[]; done: boolean;
  /** This day was skipped, or changed on its own: nothing is left to do on it. */ skipped?: boolean;
  /** Where the whole series starts, whatever day of it this is. */ first?: DayTime;
  /** Where the plan has this day, when it was moved. */ planned?: DayTime;
  repeat?: string; interval?: number; byday?: number[]; time?: string | null; date?: string; notes?: string | null; barn?: string | null };

// One assigned item: who it is for, a Done button, and a way to change who.
export function AssignedRow({ a, people, me, canAssign, mine, canClaim = false, extra, asks = false }: { extra?: ReactNode; asks?: boolean; a: AssignedRowData; people: Person[]; me: string | null; canAssign: boolean; mine: boolean; canClaim?: boolean }) {
  const [r, action, pending] = useActionState(doneAction, null);
  const [r2, assign, pending2] = useActionState(assignAction, null);
  const [open, setOpen] = useState(false);
  const [who, setWho] = useState(a.assignees);
  const names = new Map(people.map((p) => [p.userId, p.name]));
  const [cr, setCr] = useState<Result | null>(null);
  const [claiming, startClaim] = useTransition();
  const [editing, setEditing] = useState(false);
  const repeating = !!a.repeat && a.repeat !== "none", left = !a.done && !a.skipped;
  return (
    <li className="grid gap-2 rounded-[16px] border border-line bg-card p-4">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="mr-1 text-[17px]">{a.title}</h3>
        {a.done && <Badge tone="ok">Done</Badge>}
        {a.skipped && <Badge>Skipped</Badge>}
      </div>
      <p className="text-[15px] text-muted">{a.when}{a.horse ? ` · ${a.horse}` : ""} · For: {assigneeNames(a.assignees, names, me)}{repeating ? ` · ${repeatWords(a.repeat!, a.byday ?? [], a.interval)}` : ""}</p>
      <div className="flex flex-wrap gap-2">
        {mine && left && !asks && (
          <form action={action}>
            <input type="hidden" name="event" value={a.eventId} /><input type="hidden" name="at" value={a.originalAt} />
            <Button type="submit" variant="primary" size="sm" icon="check" disabled={pending} aria-label={`Mark done: ${a.title}`}>Done</Button>
          </form>
        )}
        {canClaim && !mine && left && <Button size="sm" variant="primary" icon="user" disabled={claiming} onClick={() => startClaim(async () => setCr(await claimAction(a.eventId, true)))} aria-label={`Take this chore: ${a.title}`}>{a.assignees.length ? "Take it too" : "Take it"}</Button>}
        {canClaim && mine && left && <Button size="sm" disabled={claiming} onClick={() => startClaim(async () => setCr(await claimAction(a.eventId, false)))} aria-label={`Give back: ${a.title}`}>Give back</Button>}
        {canAssign && !open && <Button size="sm" icon="user" onClick={() => setOpen(true)} aria-label={`Change who it is for: ${a.title}`}>Change who</Button>}
        {canAssign && a.date && !editing && !a.skipped && <Button size="sm" icon="pencil" onClick={() => setEditing(true)} aria-label={`Edit chore: ${a.title}`}>Edit</Button>}
      </div>
      {extra}
      <Note r={cr} />
      {canAssign && editing && a.date && <ChoreEdit a={a} people={people} me={me} onClose={() => setEditing(false)} />}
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


/** Edit a chore: this day only, or the whole series. */
function ChoreEdit({ a, people, me, onClose }: { a: AssignedRowData; people: Person[]; me: string | null; onClose: () => void }) {
  const repeating = !!a.repeat && a.repeat !== "none";
  const [scope, setScope] = useState<"once" | "series">(repeating ? "once" : "series");
  const [who, setWho] = useState(a.assignees);
  const [rep, setRep] = useState(planChoice(a.repeat, a.interval));
  // What the member typed stays, whatever they pick next to it. The rest follows what is being changed.
  const [typed, setTyped] = useState<{ date?: string; time?: string }>({});
  const pickScope = (s: "once" | "series") => { setScope(s); setTyped({}); };
  const [days, setDays] = useState<number[]>(a.byday ?? []);
  const [r, run, pending] = useActionState<Result | null, FormData>(choreEditAction, null);
  const [r2, setR2] = useState<Result | null>(null);
  const [skipping, startSkip] = useTransition();
  const from = startOf({ repeating, done: a.done, shown: { date: a.date ?? "", time: a.time ?? null }, planned: a.planned, first: a.first }, scope, rep);
  const goesOn = scope === "series" && repeating && rep !== "none";
  return (
    <form action={run} className="grid gap-3 border-t border-line pt-3" aria-label={`Edit ${a.title}`}>
      <input type="hidden" name="event" value={a.eventId} /><input type="hidden" name="at" value={a.originalAt} /><input type="hidden" name="barn" value={a.barn ?? ""} />
      <input type="hidden" name="scope" value={scope} />
      {who.map((w) => <input key={w} type="hidden" name="assignee" value={w} />)}
      {days.map((d) => <input key={d} type="hidden" name="byday" value={d} />)}
      {repeating && (
        <fieldset className="grid gap-1">
          <legend className="mb-1 font-semibold">Change which?</legend>
          <label className="flex min-h-12 items-center gap-3"><input type="radio" className="h-5 w-5" checked={scope === "once"} onChange={() => pickScope("once")} />Only {a.when}</label>
          {a.first && <label className="flex min-h-12 items-center gap-3"><input type="radio" className="h-5 w-5" checked={scope === "series"} onChange={() => pickScope("series")} />Every time it repeats</label>}
        </fieldset>
      )}
      <Field label="Chore" htmlFor={`ce-${a.eventId}-t`}><TextInput id={`ce-${a.eventId}-t`} name="title" required maxLength={200} defaultValue={a.title} /></Field>
      <div className="grid gap-3 md:grid-cols-3">
        <Field label={goesOn ? "First date" : "Date"} htmlFor={`ce-${a.eventId}-d`}><TextInput id={`ce-${a.eventId}-d`} name="date" type="date" required value={typed.date ?? from.date} onChange={(e) => setTyped({ ...typed, date: e.target.value })} /></Field>
        <Field label="Time (optional)" htmlFor={`ce-${a.eventId}-h`}><TextInput id={`ce-${a.eventId}-h`} name="time" type="time" value={typed.time ?? from.time ?? ""} onChange={(e) => setTyped({ ...typed, time: e.target.value })} /></Field>
        {scope === "series" && (
          <Field label="Repeats" htmlFor={`ce-${a.eventId}-r`}>
            <Select id={`ce-${a.eventId}-r`} name="repeat" value={rep} onChange={(e) => setRep(e.target.value)}>{planChoice(a.repeat, a.interval) === "keep" && <option value="keep">{repeatWords(a.repeat!, a.byday ?? [], a.interval)}</option>}<option value="none">Does not repeat</option><option value="daily">Every day</option><option value="weekly">Every week</option></Select>
          </Field>
        )}
      </div>
      {scope === "series" && rep === "weekly" && (
        <fieldset className="flex flex-wrap gap-2"><legend className="mb-1 w-full font-semibold">On these days</legend>
          {DAY_NAMES.map((d, i) => (
            <label key={d} className="inline-flex min-h-12 min-w-14 cursor-pointer items-center justify-center gap-2 rounded-[12px] border-[1.5px] border-line px-3 has-[:checked]:border-teal has-[:checked]:bg-teal-soft">
              <input type="checkbox" checked={days.includes(i)} onChange={(e) => setDays(e.target.checked ? [...days, i] : days.filter((x) => x !== i))} className="h-5 w-5" />{d}
            </label>
          ))}
        </fieldset>
      )}
      <fieldset className="grid gap-1">
        <legend className="mb-1 font-semibold">Who is it for</legend>
        {people.map((p) => <label key={p.userId} className="flex min-h-12 items-center gap-3"><input type="checkbox" checked={who.includes(p.userId)} onChange={() => setWho(toggleAssignee(who, p.userId))} className="h-5 w-5" />{p.name}{p.userId === me ? " (you)" : ""}</label>)}
      </fieldset>
      <Field label="Notes (optional)" htmlFor={`ce-${a.eventId}-n`}><TextArea id={`ce-${a.eventId}-n`} name="notes" maxLength={2000} defaultValue={a.notes ?? ""} /></Field>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" variant="primary" size="sm" disabled={pending}>{pending ? "Saving..." : scope === "once" ? "Save for this day only" : "Save for the whole series"}</Button>
        {repeating && <Button size="sm" disabled={skipping} onClick={() => startSkip(async () => setR2(await skipOnceAction(a.eventId, a.originalAt)))}>Skip only this day</Button>}
        <Button size="sm" onClick={onClose}>Close</Button>
      </div>
      <Note r={r ?? r2} />
    </form>
  );
}
