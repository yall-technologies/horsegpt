"use client";
import { useId, useState, useTransition } from "react";
import { TextInput } from "@/components/care/fields";
import { Button } from "@core/ui";
import { findMembersAction, type MembersFound } from "../actions/find-members";

/** Search a member by name and pick one. The pick goes in the form as "user". */
export function TripMemberPick() {
  const [q, setQ] = useState("");
  const [found, setFound] = useState<MembersFound | null>(null);
  const [busy, start] = useTransition();
  const id = useId();
  const search = () => start(async () => setFound(await findMembersAction(q)));
  return (
    <div className="grid gap-2">
      <div className="field">
        <label htmlFor={id}>Their name</label>
        <div className="flex flex-wrap gap-2">
          <TextInput id={id} value={q} maxLength={80} onChange={(e) => setQ(e.target.value)} className="min-w-0 flex-1"
            onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); search(); } }} />
          <Button icon="search" onClick={search} disabled={busy}>{busy ? "Searching…" : "Search"}</Button>
        </div>
      </div>
      <p role="status" className={found ? "text-muted" : "sr-only"}>{found?.message ?? ""}</p>
      {found && found.people.length > 0 && (
        <fieldset className="grid gap-2">
          <legend className="sr-only">Members found</legend>
          {found.people.map((p) => (
            <label key={p.id} className="flex min-h-12 items-center gap-3 rounded-[12px] border border-line bg-card px-3 py-1">
              <input type="radio" name="user" value={p.id} className="h-5 w-5 accent-[var(--color-teal)]" />
              <span className="long-text min-w-0"><span className="font-semibold">{p.name}</span>{p.context && <span className="block text-[14.5px] text-muted">{p.context}</span>}</span>
            </label>
          ))}
        </fieldset>
      )}
    </div>
  );
}
