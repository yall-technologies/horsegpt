"use client";
import { ISO_DAY } from "../config/caps";
import { useActionState, useState } from "react";
import { invitePerson, type InviteState } from "./people-data";
import { ACCESS_HELP, accessFor, defaultAccess, roleName, type Access, type PageKind, type Role } from "../domain/people";
import type { PartyHit } from "../pages/page-people";
import { Badge, Button, ButtonLink, Chip, Icon } from "@core/ui";
import { PartyMark } from "./party-mark";

import { need } from "@core/data/need";
// Add someone (R2, R4, R8): who, what they are to the page, and what they can do here are picked separately.
// They get an invite; nothing changes until they say yes. Invites run out after 30 days.
export function AddSomeoneForm({ pageKind, page, back, what, roles, hits, searched, startRole }: {
  pageKind: PageKind; page: string; back: string; what: string; roles: Role[]; hits: PartyHit[]; searched: string; startRole?: Role;
}) {
  const [s, action, pending] = useActionState<InviteState, FormData>(invitePerson, {});
  const isEmail = /@/.test(searched);
  const [party, setParty] = useState<string>(hits.length === 1 && !isEmail ? need(hits[0], "hits[0]").party_id : "");
  const [role, setRole] = useState<Role>(startRole && roles.includes(startRole) ? startRole : roles.includes("trainer") ? "trainer" : need(roles[0], "role"));
  const [access, setAccess] = useState<Access>(defaultAccess(role));
  const pickRole = (r: Role) => { setRole(r); setAccess(defaultAccess(r)); };
  const levels = accessFor(role);
  const today = new Date().toISOString().slice(0, ISO_DAY);

  return (
    <form action={action} className="grid gap-6" noValidate>
      <input type="hidden" name="page_kind" value={pageKind} />
      <input type="hidden" name="page" value={page} />
      <input type="hidden" name="back" value={back} />
      <input type="hidden" name="role" value={role} />
      <input type="hidden" name="access" value={access} />
      {s.error && <p role="alert" className="error-box">{s.error}</p>}

      {searched && (
        <fieldset className="grid gap-2">
          <legend className="label mb-1">Who</legend>
          {hits.length === 0 && !isEmail && (
            <p className="text-muted">No one on HorseGPT matches &ldquo;{searched}&rdquo;. Type their email above to invite them, or add them by name below.</p>
          )}
          <ul className="grid gap-2">
            {hits.map((h) => (
              <li key={h.party_id}>
                <label className="flex min-h-14 cursor-pointer items-center gap-3 rounded-[14px] border-[1.5px] border-line bg-card px-3.5 py-2 has-[:checked]:border-teal has-[:checked]:bg-teal-soft">
                  <input type="radio" name="party" value={h.party_id} checked={party === h.party_id} onChange={() => setParty(h.party_id)} className="h-5 w-5 accent-teal" />
                  <PartyMark name={h.name} kind={h.kind} size={36} />
                  <span className="grid min-w-0 flex-1">
                    <span className="font-semibold long-text">{h.name}</span>
                    {h.detail && <span className="text-[14px] text-muted">{h.detail}</span>}
                  </span>
                  <Badge>{h.kind === "business" ? "Business" : "Person"}</Badge>
                </label>
              </li>
            ))}
            <li>
              <label className="flex min-h-14 cursor-pointer items-center gap-3 rounded-[14px] border-[1.5px] border-line bg-card px-3.5 py-2 has-[:checked]:border-teal has-[:checked]:bg-teal-soft">
                <input type="radio" name="party" value="" checked={party === ""} onChange={() => setParty("")} className="h-5 w-5 accent-teal" />
                <span className="grid">
                  <span className="font-semibold long-text">{isEmail ? `Invite ${searched}` : `Add “${searched}” by name`}</span>
                  <span className="text-[14px] text-muted">{isEmail ? "Next you send the invite link: HorseGPT can email it, or you text or copy it." : "Next you send them an invite link by text, email or copy. Nothing goes out until you do."}</span>
                </span>
              </label>
            </li>
          </ul>
          <input type="hidden" name="who" value={searched} />
          {party === "" && (
            <fieldset className="flex flex-wrap items-center gap-x-5 gap-y-1">
              <legend className="sr-only">Is this a person or a business?</legend>
              <label className="inline-flex min-h-12 items-center gap-2"><input type="radio" name="party_kind" value="person" defaultChecked className="h-5 w-5 accent-teal" />A person</label>
              <label className="inline-flex min-h-12 items-center gap-2"><input type="radio" name="party_kind" value="business" className="h-5 w-5 accent-teal" />A business</label>
            </fieldset>
          )}
        </fieldset>
      )}

      <fieldset className="grid gap-2">
        <legend className="label mb-1">What are they to {what}?</legend>
        <div className="flex flex-wrap gap-2">
          {roles.map((r) => (
            <Chip key={r} selected={role === r} onClick={() => pickRole(r)}>
              {role === r && <Icon name="check" size={18} />}{roleName(r)}
            </Chip>
          ))}
        </div>
      </fieldset>

      <fieldset className="grid gap-2">
        <legend className="label mb-1">What can they do here?</legend>
        <div className="flex flex-wrap gap-2">
          {levels.map((a) => (
            <Chip key={a} selected={access === a} onClick={() => setAccess(a)}>
              {access === a && <Icon name="check" size={18} />}{a}
            </Chip>
          ))}
        </div>
        <ul className="grid gap-1 text-[15px]" aria-label="What each choice allows">
          {levels.map((a) => (
            <li key={a} className={access === a ? "text-ink" : "text-muted"}>
              <span className="font-semibold">{a}:</span> {ACCESS_HELP[a]}
            </li>
          ))}
        </ul>
      </fieldset>

      {role === "owner" && (
        <div className="field max-w-xs">
          <label htmlFor="share">Their share</label>
          <span id="share-hint" className="hint">Percent of {what}. Leave empty for Joint, no split. All shares must add up to 100%.</span>
          <div className="flex items-center gap-2">
            <input id="share" name="share" inputMode="decimal" className="input min-h-14 md:min-h-12 tabular-nums" aria-describedby="share-hint" />
            <span aria-hidden="true" className="font-semibold">%</span>
          </div>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="field">
          <label htmlFor="starts">Starts</label>
          <input id="starts" name="starts" type="date" defaultValue={today} className="input min-h-14 md:min-h-12" />
        </div>
        <div className="field">
          <label htmlFor="ends">Ends <span className="font-normal text-muted">leave empty for no end date</span></label>
          <input id="ends" name="ends" type="date" className="input min-h-14 md:min-h-12" />
        </div>
      </div>

      <div className="field">
        <label htmlFor="note">Note <span className="font-normal text-muted">optional, they see it with the invite</span></label>
        <input id="note" name="note" maxLength={300} className="input min-h-14 md:min-h-12" />
      </div>

      <div className="grid gap-2 sm:flex sm:flex-wrap">
        <Button type="submit" variant="primary" disabled={pending || !searched} className="w-full sm:w-auto">{pending ? "Saving…" : party === "" ? "Add, then send invite" : "Send invite"}</Button>
        <ButtonLink href={back} variant="secondary" className="w-full sm:w-auto">Cancel</ButtonLink>
      </div>
      {!searched && <p className="text-[15px] text-muted">Find who you&rsquo;re adding first, above.</p>}
    </form>
  );
}
