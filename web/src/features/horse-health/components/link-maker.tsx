"use client";
import { startTransition, useActionState, useId, useState } from "react";
import { Field, FormNote, Select, TextInput } from "@/components/care/fields";
import { DownloadQr, QrSvg } from "@/components/tools/qr";
import { hoursWords } from "@/lib/number-list";
import { Button } from "@core/ui/button";
import { CopyButton } from "@core/ui/copy-button";
import { makeLinkAction, type LinkResult } from "../actions/make-link";

const LABEL_LETTERS = 80, QR_SIZE = 200;
type Props = { horseId: string; report: string; choices: number[]; usual: number; canWriteBack: boolean; emergency: boolean };

function Tick({ name, title, body, on }: { name: string; title: string; body: string; on?: boolean }) {
  return (
    <label className="flex min-h-12 cursor-pointer items-center gap-3 rounded-[12px] border border-line px-4 py-2 has-[:checked]:border-teal has-[:checked]:bg-teal-soft">
      <input type="checkbox" name={name} value="1" defaultChecked={on} className="h-6 w-6 shrink-0 accent-[#095751]" />
      <span><span className="font-semibold">{title}</span><span className="block text-[15px] text-muted">{body}</span></span>
    </label>
  );
}

/** Makes a link to the report as it stands: works without an account, ends by itself. */
export function LinkMaker({ horseId, report, choices, usual, canWriteBack, emergency }: Props) {
  const id = useId();
  const [again, setAgain] = useState(0);
  return <MakerForm key={again} id={`${id}-${again}`} more={() => setAgain((n) => n + 1)} {...{ horseId, report, choices, usual, canWriteBack, emergency }} />;
}

function MakerForm({ id, more, horseId, report, choices, usual, canWriteBack, emergency }: Props & { id: string; more: () => void }) {
  const [result, run, busy] = useActionState<LinkResult, FormData>(async (prev, f) => {
    try { return await makeLinkAction(prev, f); } catch { return { ok: false, message: "No signal. No link was made: try again when you're back online." }; }
  }, null);
  if (result?.url) return <Ready message={result.message} url={result.url} more={more} emergency={emergency} />;
  return (
    <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); startTransition(() => run(f)); }}>
      <input type="hidden" name="horse" value={horseId} /><input type="hidden" name="report" value={report} />
      <div className="grid gap-4 md:grid-cols-2">
        <Field label="Who it's for (optional)" htmlFor={`${id}-label`} hint="Only you and the horse's owner see this."><TextInput id={`${id}-label`} name="label" maxLength={LABEL_LETTERS} autoComplete="off" aria-describedby={`${id}-label-hint`} /></Field>
        <Field label="Works for" htmlFor={`${id}-hours`}><Select id={`${id}-hours`} name="hours" defaultValue={String(emergency ? choices.at(-1) : usual)}>{choices.map((h) => <option key={h} value={h}>{hoursWords(h)}</option>)}</Select></Field>
      </div>
      <Tick name="photos" title="Send photos and papers too" body="Every photo, X-ray and paper on the records in this report." />
      {canWriteBack && <Tick name="notes" title="Let them write a note back" body="It comes to you, and you pick whether it goes on the horse." on />}
      <div><Button type="submit" variant="primary" icon="link" disabled={busy} aria-busy={busy}>{busy ? "Making the link…" : "Make a link"}</Button></div>
      <FormNote result={result} />
    </form>
  );
}

function Ready({ message, url, more, emergency }: { message: string; url: string; more: () => void; emergency: boolean }) {
  return (
    <div className="grid gap-4">
      <p role="status" className="font-semibold">{message}</p>
      <Field label="Your link" htmlFor="health-link"><TextInput id="health-link" readOnly value={url} onFocus={(e) => e.currentTarget.select()} /></Field>
      <div className="flex flex-wrap gap-2"><CopyButton text={url} label="Copy the link" /><Button onClick={more}>Make another</Button></div>
      <div className="grid justify-items-start gap-2">
        <p>{emergency ? "Save this code, print it and hang it on the stall. Anyone who scans it sees the card until the link ends." : "Or let them scan this with their phone's camera."}</p>
        <QrSvg text={url} label="Code that opens the link" size={QR_SIZE} level="L" />
        <DownloadQr text={url} fileName="horse-link" level="L" />
      </div>
    </div>
  );
}
