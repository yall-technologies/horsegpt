"use client";
import { useActionState } from "react";
import { buttonClass } from "@core/ui";
import { CAP_REF } from "../config/caps";
import { PersonPicker } from "../people/person-picker";
import { friendAction, listAction, type FriendFormState } from "./friend-actions";
import type { FriendState } from "./friend-data";

// Small client forms for W32: friend button, one-tap row actions, new list, add someone to a list.
function Said({ s }: { s: FriendFormState }) {
  return s.error ? <p role="alert" className="basis-full text-[14.5px] text-error">{s.error}</p> : null;
}
const LABEL: Record<FriendState, string> = { none: "Add friend", sent: "Cancel request", received: "Accept friend", friends: "Unfriend" };

export function FriendButton({ user, state, row }: { user: string; state: FriendState; row: string | null }) {
  const [s, run, pending] = useActionState<FriendFormState, FormData>(friendAction, {});
  const what = state === "none" ? "ask" : state === "received" ? "accept" : "end";
  return (
    <form action={run} className="flex flex-wrap items-center gap-2">
      <input type="hidden" name="do" value={what} /><input type="hidden" name="user" value={user} />
      {row && <input type="hidden" name="row" value={row} />}
      <button type="submit" disabled={pending} className={buttonClass(state === "none" || state === "received" ? "primary" : "secondary", "md")}>{LABEL[state]}</button>
      <Said s={s} />
    </form>
  );
}

export function RowAct({ kind, fields, label, danger }: { kind: "friend" | "list"; fields: Record<string, string>; label: string; danger?: boolean }) {
  const [s, run, pending] = useActionState<FriendFormState, FormData>(kind === "friend" ? friendAction : listAction, {});
  return (
    <form action={run} className="flex flex-wrap items-center gap-2">
      {Object.entries(fields).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      <button type="submit" disabled={pending} className={`inline-flex min-h-12 items-center rounded-[12px] px-3 font-semibold hover:bg-side ${danger ? "text-error" : ""}`}>{label}</button>
      <Said s={s} />
    </form>
  );
}

export function MakeList() {
  const [s, run, pending] = useActionState<FriendFormState, FormData>(listAction, {});
  return (
    <form action={run} className="flex flex-wrap items-end gap-2">
      <input type="hidden" name="do" value="make" />
      <label className="grid flex-1 gap-1 font-semibold">New list<input name="name" required maxLength={CAP_REF} className="input min-h-12" placeholder="Barn friends" /></label>
      <button type="submit" disabled={pending} className={buttonClass("primary", "md")}>Make list</button>
      <Said s={s} />
    </form>
  );
}

export function AddToList({ list }: { list: string }) {
  const [s, run, pending] = useActionState<FriendFormState, FormData>(listAction, {});
  return (
    <form action={run} className="grid gap-2">
      <input type="hidden" name="do" value="add" /><input type="hidden" name="list" value={list} />
      <PersonPicker idPrefix={`list-${list}`} label="Add someone" />
      <button type="submit" disabled={pending} className={buttonClass("primary", "md", "justify-self-start")}>Add</button>
      <Said s={s} />
    </form>
  );
}
