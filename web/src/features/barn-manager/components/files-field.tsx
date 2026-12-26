"use client";
import { useRef, useState } from "react";
import { shrinkPhoto } from "@core/photos/shrink";
import { Button, Icon } from "@core/ui";

type Sent = { path: string; name: string };
const shortName = (path: string) => (path.endsWith(".pdf") ? "PDF" : "Photo");

async function sendFile(barn: string, file: File): Promise<{ path?: string; error?: string }> {
  const body = new FormData();
  body.set("barn", barn);
  body.set("file", await shrinkPhoto(file));
  try {
    const res = await fetch("/api/barn/files", { method: "POST", body });
    return (await res.json()) as { path?: string; error?: string };
  } catch { return { error: "No signal. The file didn't upload: try again." }; }
}

/** Photos or one file, sent as soon as they are picked. The form keeps where each one is stored. */
export function FilesField({ name, label, hint, barn, many, had }: { name: string; label: string; hint?: string; barn: string; many: boolean; had: readonly string[] }) {
  const input = useRef<HTMLInputElement>(null);
  const [files, setFiles] = useState<Sent[]>(had.map((path) => ({ path, name: shortName(path) })));
  const [sending, setSending] = useState(false);
  const [note, setNote] = useState("");
  const add = async (picked: File[]) => {
    setSending(true); setNote("");
    for (const file of picked) {
      const r = await sendFile(barn, file);
      if (r.path) { const one = { path: r.path, name: file.name }; setFiles((f) => (many ? [...f, one] : [one])); } else setNote(r.error ?? "The file didn't upload. Try again.");
    }
    setSending(false);
  };
  return (
    <div className="grid gap-2">
      <p className="font-semibold">{label}</p>
      {files.map((f) => <input key={f.path} type="hidden" name={name} value={f.path} />)}
      <input ref={input} type="file" className="sr-only" tabIndex={-1} aria-label={label} multiple={many} accept={many ? "image/*" : "image/*,application/pdf"}
        onChange={(e) => { const picked = [...(e.target.files ?? [])]; e.target.value = ""; if (picked.length) void add(picked); }} />
      <Button icon="camera" onClick={() => input.current?.click()} disabled={sending} className="justify-self-start max-md:w-full">{sending ? "Uploading..." : many ? "Add photos" : files.length ? "Change it" : "Pick a file"}</Button>
      {files.length > 0 && (
        <ul className="grid gap-1.5">
          {files.map((f, i) => (
            <li key={f.path} className="flex min-h-12 items-center gap-2 rounded-[10px] border border-line pl-3">
              <Icon name="check" size={18} className="shrink-0 text-ok" /><span className="min-w-0 flex-1 truncate">{f.name}</span>
              <Button size="sm" variant="ghost" aria-label={`Take off file ${i + 1}`} onClick={() => setFiles(files.filter((x) => x.path !== f.path))}>Take off</Button>
            </li>
          ))}
        </ul>
      )}
      {hint && <p className="hint">{hint}</p>}
      <p role="status" className="text-error empty:hidden">{note}</p>
    </div>
  );
}
