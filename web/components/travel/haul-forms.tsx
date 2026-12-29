"use client";
import Link from "next/link";
import { useId, useRef, useState } from "react";
import { contactHaulAction, postHaulAction, type FormResult } from "@/app/(app)/travel/actions";
import { Field, Select, TextArea, TextInput } from "@/components/care/fields";
import { Button } from "@core/ui";
import { US_STATES } from "@/lib/travel/states";
import { Note, Submit, useKeepForm } from "./ui";

const STATES = US_STATES.map(([c, n]) => <option key={c} value={c}>{n}</option>);

// Post "I have room" or "I need a ride".
export function HaulPostForm({ today }: { today: string }) {
  const { state: s, run, onSubmit, pending } = useKeepForm<FormResult>(postHaulAction, null);
  const form = useRef<HTMLFormElement>(null);
  const [kind, setKind] = useState<"have_room" | "need_ride">("have_room");
  return (
    <form ref={form} action={run} onSubmit={onSubmit} className="grid gap-4" key={s?.ok ? s.id : "form"}>
      <fieldset className="grid gap-2">
        <legend className="mb-1 font-semibold">What are you posting?</legend>
        <div className="grid grid-cols-2 gap-2">
          {([["have_room", "I have room"], ["need_ride", "I need a ride"]] as const).map(([v, l]) => (
            <label key={v} className={`flex min-h-14 items-center gap-2 rounded-[12px] border-[1.5px] px-3 font-semibold ${kind === v ? "border-teal bg-teal-soft" : "border-line bg-card"}`}>
              <input type="radio" name="kind" value={v} checked={kind === v} onChange={() => setKind(v)} className="h-5 w-5 accent-[var(--color-teal)]" />{l}
            </label>
          ))}
        </div>
      </fieldset>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-1">
        <Field label="From town (optional)" htmlFor="fromCity"><TextInput id="fromCity" name="fromCity" maxLength={80} /></Field>
        <Field label="From state" htmlFor="fromState"><Select id="fromState" name="fromState" required defaultValue=""><option value="">Pick a state</option>{STATES}</Select></Field>
        <Field label="To town (optional)" htmlFor="toCity"><TextInput id="toCity" name="toCity" maxLength={80} /></Field>
        <Field label="To state" htmlFor="toState"><Select id="toState" name="toState" required defaultValue=""><option value="">Pick a state</option>{STATES}</Select></Field>
        <Field label="Leaving on" htmlFor="date"><TextInput id="date" name="date" type="date" required min={today} /></Field>
        <Field label={kind === "have_room" ? "Spaces open (optional)" : "Horses to haul (optional)"} htmlFor="spaces">
          <TextInput id="spaces" name="spaces" type="number" inputMode="numeric" min={1} max={30} />
        </Field>
      </div>
      <Field label="Notes (optional)" htmlFor="haul-notes" hint="Trailer type, stops on the way, what's included. Don't post your phone number: members message you here.">
        <TextArea id="haul-notes" name="notes" maxLength={1000} aria-describedby="haul-notes-hint" />
      </Field>
      <Note result={s} />
      <Submit pending={pending} busy="Posting…" icon="send" className="justify-self-start">Post it</Submit>
    </form>
  );
}

// Message the person who posted, or ask for a quote with a ready-made message.
export function HaulContact({ postId, name, route, date, kind }: { postId: string; name: string; route: string; date: string; kind: "have_room" | "need_ride" }) {
  const { state: s, run, onSubmit, pending } = useKeepForm<FormResult>(contactHaulAction, null);
  const [open, setOpen] = useState<null | "message" | "quote">(null);
  const id = useId();
  const quote = kind === "have_room"
    ? `Hi ${name}, I saw your haul from ${route} on ${date}. Could you give me a quote to haul my horse? How many horses, where to pick up, and any stops are below.\n\nHorses: \nPick up: \nDrop off: `
    : `Hi ${name}, I saw you need a ride from ${route} on ${date}. I may have room. Here's what I can offer and my price:\n\n`;
  if (s?.ok) {
    return (
      <div className="grid gap-2">
        <Note result={s} />
        <Link href={s.id ? `/messages/${s.id}` : "/messages"} className="font-semibold">Open the conversation</Link>
      </div>
    );
  }
  return (
    <div className="grid gap-2">
      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant={open === "message" ? "primary" : "secondary"} icon="envelope" aria-expanded={open === "message"} onClick={() => setOpen(open === "message" ? null : "message")}>Message</Button>
        <Button size="sm" variant={open === "quote" ? "primary" : "secondary"} icon="doc" aria-expanded={open === "quote"} onClick={() => setOpen(open === "quote" ? null : "quote")}>
          {kind === "have_room" ? "Ask for a quote" : "Offer a ride"}
        </Button>
      </div>
      {open && (
        <form action={run} onSubmit={onSubmit} className="grid gap-2" key={open}>
          <input type="hidden" name="post" value={postId} />
          <label htmlFor={id} className="font-semibold">{open === "quote" ? (kind === "have_room" ? "Quote request" : "Your offer") : "Message"} to {name}</label>
          <textarea id={id} name="body" required maxLength={2000} rows={open === "quote" ? 6 : 3} defaultValue={open === "quote" ? quote : ""}
            placeholder="Say hello and what you need" className="input min-h-24 py-3 text-[16.5px] md:text-base" />
          <Note result={s} />
          <Submit pending={pending} busy="Sending…" icon="send" className="justify-self-start">Send</Submit>
        </form>
      )}
    </div>
  );
}
