"use client";
import type { RefObject } from "react";
import { openTag } from "../../domain/text-parts";
import type { ChatPerson } from "../../domain/types";

const SHOWN = 6;
/** Type @ in a group and pick who it's for. They get a note even when the chat is muted to names only. */
export function NameHelp({ box, text, people, everyone, onPick }: { box: RefObject<HTMLTextAreaElement | null>; text: string; people: ChatPerson[]; everyone: boolean; onPick: (text: string) => void }) {
  const tag = people.length ? openTag(text) : null;
  if (tag === null) return null;
  const names = [...(everyone ? ["everyone"] : []), ...people.map((p) => p.name)].filter((n) => n.toLowerCase().startsWith(tag.toLowerCase()) && n.toLowerCase() !== tag.toLowerCase()).slice(0, SHOWN);
  if (!names.length) return null;
  const pick = (name: string) => { onPick(`${text.slice(0, text.length - tag.length)}${name} `); box.current?.focus(); };
  return (
    <ul aria-label="People to name" className="flex gap-2 overflow-x-auto">
      {names.map((n) => <li key={n}><button type="button" onClick={() => pick(n)} className="min-h-11 whitespace-nowrap rounded-full border border-line bg-card px-4 text-[15px] font-semibold hover:bg-soft">@{n}</button></li>)}
    </ul>
  );
}
