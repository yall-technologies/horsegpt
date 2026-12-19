"use client";
import { BYTES_PER_MB_DISPLAY, COMMUNITY_FILES } from "../config/caps";
import { useId, useState } from "react";
import { Button } from "@core/ui/button";
import { Icon } from "@core/ui/icons";
import { Field, TextArea } from "@/components/care/fields";
import { UploadSession } from "@features/uploads-documents";

// Add results from a photo of the posted results or a PDF. Uses the same reading and one-question-at-a-time
// review as files added in chat (app/api/uploads), so nothing is saved until the member says so.
export function FileAdd({ kind }: { kind: "photo" | "pdf" }) {
  const [files, setFiles] = useState<File[]>([]);
  const [note, setNote] = useState("");
  const [go, setGo] = useState(0);
  const id = useId();
  if (go) {
    return (
      <div className="grid gap-3">
        <ol className="list-none"><UploadSession key={go} files={files} note={note.trim() || null} /></ol>
        <Button variant="secondary" icon="plus" onClick={() => { setGo(0); setFiles([]); }} className="justify-self-start">Add another</Button>
      </div>
    );
  }
  return (
    <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); if (files.length) setGo(Date.now()); }}>
      <label htmlFor={`${id}-f`}
        className="grid min-h-40 cursor-pointer place-items-center gap-2 rounded-[16px] border-[1.5px] border-dashed border-dash bg-side px-4 py-6 text-center hover:bg-soft">
        <Icon name={kind === "photo" ? "camera" : "file"} size={32} className="text-teal-dark" />
        <span className="text-[17px] font-semibold">{kind === "photo" ? "Take or pick a photo of the posted results" : "Pick the results PDF"}</span>
        <span className="text-[15px] text-muted">{kind === "photo" ? "The whole sheet in the frame, flat and in focus. Up to 6 photos." : "Results sheet, time sheet or the producer's emailed results."}</span>
        <input id={`${id}-f`} type="file" className="sr-only" multiple={kind === "photo"}
          accept={kind === "photo" ? "image/*,.heic,.heif" : "application/pdf,.pdf"} {...(kind === "photo" ? { capture: "environment" as const } : {})}
          onChange={(e) => setFiles([...(e.target.files ?? [])].slice(0, COMMUNITY_FILES))} />
      </label>
      {files.length > 0 && (
        <ul className="grid gap-1.5" aria-label="Picked files">
          {files.map((f, i) => (
            <li key={`${f.name}-${i}`} className="flex min-h-12 items-center gap-2 rounded-[12px] border border-line px-3">
              <Icon name={kind === "photo" ? "photo" : "file"} className="text-muted" /><span className="min-w-0 flex-1 truncate">{f.name}</span>
              <span className="text-[14px] text-muted num">{(f.size / BYTES_PER_MB_DISPLAY).toFixed(1)} MB</span>
            </li>
          ))}
        </ul>
      )}
      <Field label="Anything to know? (optional)" htmlFor={`${id}-n`} hint="For example: the event and date if they're not on the sheet.">
        <TextArea id={`${id}-n`} value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} aria-describedby={`${id}-n-hint`} />
      </Field>
      <Button type="submit" variant="primary" disabled={!files.length} className="w-full md:w-auto md:justify-self-start">Read {kind === "photo" ? (files.length > 1 ? "the photos" : "the photo") : "the PDF"}</Button>
    </form>
  );
}
