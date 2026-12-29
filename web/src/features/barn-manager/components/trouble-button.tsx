"use client";
import { useState } from "react";
import { TextArea } from "@/components/care/fields";
import { Button } from "@core/ui";
import { tellTrouble } from "../actions/tell-trouble";
import { RunButton } from "./tap-button";

const ROWS = 2;

/** Something looks wrong with a horse: a note on its record, and its owner is told. */
export function TroubleButton({ barn, horse, name }: { barn: string; horse: string; name: string }) {
  const [open, setOpen] = useState(false);
  const [words, setWords] = useState("");
  if (!open) return <Button icon="alert" onClick={() => setOpen(true)} className="justify-self-start max-md:w-full">Something&apos;s wrong</Button>;
  return (
    <div className="grid gap-2">
      <TextArea aria-label={`What looks wrong with ${name}`} placeholder="What do you see?" rows={ROWS} maxLength={400} value={words} onChange={(e) => setWords(e.target.value)} />
      <div className="flex flex-wrap gap-2">
        <RunButton label="Save and tell the owner" variant="primary" go={() => tellTrouble(barn, horse, words)} />
        <Button size="sm" variant="ghost" onClick={() => setOpen(false)}>Never mind</Button>
      </div>
    </div>
  );
}
