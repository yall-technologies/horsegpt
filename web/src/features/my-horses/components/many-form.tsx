"use client";
import Link from "next/link";
import { useActionState } from "react";
import { Button } from "@core/ui";
import { keepTyped } from "@core/ui/keep-typed";
import { addMany, type ManyState } from "../actions/add-many";
import { Said } from "./said";

export function ManyForm({ most }: { most: number }) {
  const [s, add, adding] = useActionState<ManyState, FormData>(addMany, null);
  return (
    <form action={add} onSubmit={keepTyped(add)} className="grid gap-4">
      <div className="field">
        <label htmlFor="many">One horse on each line, up to {most}</label>
        <p id="many-hint" className="text-muted">Registered name, barn name, breed, sex, color, year foaled. Only the name is needed. Rows copied from a spreadsheet work too.</p>
        <textarea key={s?.typed ?? ""} id="many" name="horses" rows={10} defaultValue={s?.typed} aria-describedby="many-hint" autoComplete="off" spellCheck={false}
          placeholder={"Sample Dusty Echo, Dusty, Quarter Horse, mare, Bay, 2019\nSample Noble Grove, Bear"} className="input" />
      </div>
      <Said s={s} />
      {s && s.problems.length > 0 && <ul className="grid gap-2" data-testid="many-problems">{s.problems.map((p) => <li key={p.line} className="rounded-[12px] border border-line bg-card px-4 py-2 long-text"><span className="font-semibold">Line {p.line}, {p.text}: </span>{p.problem}</li>)}</ul>}
      <div className="flex flex-wrap items-center gap-4"><Button type="submit" variant="primary" icon="plus" disabled={adding}>{adding ? "Adding…" : "Add these horses"}</Button>
        {s?.ok && <Link href="/horses" className="inline-flex min-h-12 items-center font-semibold">See your horses</Link>}</div>
    </form>
  );
}
