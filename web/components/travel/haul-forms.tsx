"use client";
import Link from "next/link";
import { useId, useState } from "react";
import { contactHaulAction, type FormResult } from "@/app/(app)/travel/actions";
import { Button } from "@core/ui";
import { Note, Submit, useKeepForm } from "./ui";

// Message the person who posted, or ask for a quote with a ready-made message.
// `asksHere`: the post already has its own "Ask for a space" form, so only the plain message shows.
export function HaulContact({ postId, name, route, date, kind, asksHere = false }: {
  postId: string; name: string; route: string; date: string; kind: "have_room" | "need_ride"; asksHere?: boolean;
}) {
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
        {!asksHere && <Button size="sm" variant={open === "quote" ? "primary" : "secondary"} icon="doc" aria-expanded={open === "quote"} onClick={() => setOpen(open === "quote" ? null : "quote")}>
          {kind === "have_room" ? "Ask for a quote" : "Offer a ride"}
        </Button>}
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
