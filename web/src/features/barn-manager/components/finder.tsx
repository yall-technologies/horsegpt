"use client";
import { useId, useState, useTransition, type ReactNode } from "react";
import { Field, TextInput } from "@/components/care/fields";
import { Button } from "@core/ui";
import { findFarms } from "../actions/find-farms";
import { findMembers } from "../actions/find-members";
import type { Found } from "../domain/found";
import { Row, Rows } from "./panel";

const LOOK = { farms: findFarms, members: findMembers } as const;

/** Type a name, see who or what matches, and do something with one of them. */
export function Finder({ what, label, side, hide = [] }: { what: keyof typeof LOOK; label: string; side: (one: Found) => ReactNode; hide?: readonly string[] }) {
  const id = useId();
  const [words, setWords] = useState("");
  const [found, setFound] = useState<Found[] | null>(null);
  const [busy, start] = useTransition();
  const shown = found?.filter((f) => !hide.includes(f.id)) ?? [];
  return (
    <div className="grid gap-3">
      <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); start(async () => setFound(await LOOK[what](words).catch(() => []))); }}>
        <Field label={label} htmlFor={id} className="min-w-0 flex-1 basis-56"><TextInput id={id} value={words} onChange={(e) => setWords(e.target.value)} type="search" autoComplete="off" /></Field>
        <Button type="submit" icon="search" disabled={busy || !words.trim()} className="max-md:w-full">{busy ? "Looking..." : "Search"}</Button>
      </form>
      {found && !shown.length && <p role="status" className="text-muted">Nobody and nothing by that name. Try fewer letters.</p>}
      {shown.length > 0 && <Rows label="Search results">{shown.map((f) => <Row key={f.id} title={f.name} more={f.more} side={side(f)} />)}</Rows>}
    </div>
  );
}
