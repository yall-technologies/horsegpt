"use client";
import Image from "next/image";
import { useCallback, useEffect, useRef, useState } from "react";
import type { Extraction, Proposal } from "../../domain/extract-core";
import { supabaseBrowser } from "@core/supabase/client";
import { withoutLocation } from "@core/photos/strip-location";
import { useT } from "@core/i18n/client";
import { ButtonLink } from "@core/ui/button";
import { ErrorState } from "@core/ui/error-state";
import { LoadingRows } from "@core/ui/skeleton";
import { FileCard } from "./file-card";
import { UploadReview, type ReviewState } from "./upload-review";
import { FIELD, FILE } from "../../config/limits";
import { BYTES_PER_MIB, HEX_RADIX } from "@core/config/units";

const DIRECT_OVER = FILE.directUploadMiB * BYTES_PER_MIB; // bigger files go straight to the member's private folder from the phone

function kindOf(f: File) {
  if (f.type.startsWith("image/") || /\.(heic|heif)$/i.test(f.name)) return "photo" as const;
  if (f.type === "application/pdf" || /\.pdf$/i.test(f.name)) return "pdf" as const;
  if (f.type.startsWith("video/") || /\.(mov|mp4|m4v)$/i.test(f.name)) return "video" as const;
  if (/\.(csv|xlsx?)$/i.test(f.name)) return "sheet" as const;
  return "other" as const;
}

export type SessionReady = { uploadId: string; proposal: Proposal; extractions: Extraction[] };

// One "here are some files" turn in chat: the files, the member's note, then reading, then the review.
export function UploadSession({ files, note, onReady, onState, saveRef }: {
  files: File[]; note: string | null;
  onReady?: (r: SessionReady) => void; onState?: (s: ReviewState) => void; saveRef?: React.MutableRefObject<(() => void) | null>;
}) {
  const t = useT();
  const [phase, setPhase] = useState<"sending" | "reading" | "review" | "waiting" | "error">("sending");
  const [error, setError] = useState<{ title: string; body: string; retry: boolean } | null>(null);
  const [ready, setReady] = useState<SessionReady | null>(null);
  const [seen, setSeen] = useState<string | null>(null);
  const started = useRef(false);
  const uploadId = useRef<string>("");

  const run = useCallback(async () => {
    setError(null);
    setPhase("sending");
    if (!navigator.onLine) {
      setError({ title: "No signal", body: "Your files are still here on the phone. Tap Send again when you have signal.", retry: true });
      setPhase("error");
      return;
    }
    uploadId.current ||= crypto.randomUUID();
    const form = new FormData();
    form.set("uploadId", uploadId.current);
    if (note) form.set("note", note);
    const stored: { path: string; name: string; size: number; type: string; sha256: string }[] = [];
    try {
      const big = files.filter((f) => f.size > DIRECT_OVER);
      if (big.length) {
        const sb = supabaseBrowser();
        const { data } = await sb.auth.getUser();
        if (!data.user) throw new Error("Sign in again to send big files.");
        for (const [i, picked] of big.entries()) {
          const f = await withoutLocation(picked);
          const path = `${data.user.id}/${uploadId.current}/big-${i}-${f.name.replace(/[^\w.-]+/g, "_").slice(-FIELD.name)}`;
          const { error: e } = await sb.storage.from("records").upload(path, f, { contentType: f.type || ({ heic: "image/heic", heif: "image/heif", mov: "video/quicktime", mp4: "video/mp4", m4v: "video/mp4", pdf: "application/pdf" } as Record<string, string>)[f.name.split(".").pop()?.toLowerCase() ?? ""] || "application/octet-stream" });
          if (e) throw new Error(/not found/i.test(e.message) ? "File storage isn't switched on yet, so nothing was uploaded." : "A big file didn't upload. Check your signal and try again.");
          // The file's fingerprint, so the same file added twice is caught without reading it back on the server.
          const hash = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", await f.arrayBuffer())), (b) => b.toString(HEX_RADIX).padStart(2, "0")).join("");
          stored.push({ path, name: f.name, size: f.size, type: f.type, sha256: hash });
        }
      }
      for (const f of files) if (f.size <= DIRECT_OVER) form.append("file", f, f.name);
      form.set("stored", JSON.stringify(stored));
      setPhase("reading");
      const res = await fetch("/api/uploads", { method: "POST", body: form });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError({
          title: data.missing ? "Uploads aren't switched on yet" : "I couldn't read these files",
          body: data.error ?? "Something went wrong. Try again.",
          retry: !data.missing,
        });
        setPhase("error");
        return;
      }
      if (data.seenBefore?.length) {
        const s = data.seenBefore[0];
        setSeen(`You added ${s.name} before, on ${new Date(s.at).toLocaleDateString("en-US", { month: "short", day: "numeric" })}. Matching keeps it from making duplicates.`);
      }
      if (data.waiting) { setPhase("waiting"); return; }
      const r = { uploadId: data.uploadId as string, proposal: data.proposal as Proposal, extractions: (data.extractions ?? []) as Extraction[] };
      setReady(r);
      setPhase("review");
      onReady?.(r);
    } catch (e) {
      setError({ title: navigator.onLine ? "The files didn't send" : "No signal", body: navigator.onLine ? (e as Error).message : "Your files are still here. Try again when you have signal.", retry: true });
      setPhase("error");
    }
  }, [files, note, onReady]);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void run();
  }, [run]);

  const infoFor = (f: File) => (ready?.proposal.files.find((x) => x.name === f.name) ?? { name: f.name, kind: kindOf(f), size: f.size, pages: null, path: null });
  return (
    <>
      <li className="mt-5 grid justify-items-end gap-2">
        <h2 className="sr-only">You added:</h2>
        <div className="flex w-full flex-col items-end gap-2 md:flex-row md:flex-wrap md:justify-end">
          {files.map((f, i) => <FileCard key={`${f.name}-${i}`} info={infoFor(f)} file={f} status={phase === "sending" ? "Sending…" : null} />)}
        </div>
        {note && <p className="max-w-[88%] whitespace-pre-wrap rounded-[22px] bg-soft px-[18px] py-3 text-[16.5px] long-text md:max-w-[80%]">{note}</p>}
      </li>
      <li className="mb-4 mt-5 flex gap-3.5">
        <Image src="/logo-96.png" alt="" width={30} height={30} className="mt-0.5 hidden h-[30px] w-[30px] shrink-0 rounded-[8px] md:block" />
        <div className="min-w-0 flex-1">
          <h2 className="sr-only">HorseGPT said:</h2>
          {(phase === "sending" || phase === "reading") && (
            <div className="grid grid-cols-1 gap-3">
              <p className="text-[16px] font-semibold text-muted" aria-live="polite">
                {phase === "sending" ? `Sending ${files.length === 1 ? "the file" : `${files.length} files`}…` : `Reading ${files.length === 1 ? "the file" : `${files.length} files`} and checking the horse registry…`}
              </p>
              <LoadingRows label="Reading your files" rows={3} />
              <p className="text-[14.5px] text-muted">This takes up to a minute. You can keep chatting; nothing is saved until you say so.</p>
            </div>
          )}
          {phase === "waiting" && (
            <div role="status" className="grid gap-3 rounded-[16px] border border-line bg-side p-4">
              <p className="text-[17px]"><strong>{t("papers.kept")}</strong> {t("papers.keptBody")}</p>
              <ButtonLink href="/uploads" variant="secondary" className="md:justify-self-start">{t("papers.openAll")}</ButtonLink>
            </div>
          )}
          {phase === "error" && error && <ErrorState title={error.title} body={error.body} onRetry={error.retry ? run : undefined} />}
          {seen && <p className="mb-2 rounded-[12px] bg-side px-3.5 py-2.5 text-[15px]">{seen}</p>}
          {phase === "review" && ready && <UploadReview uploadId={ready.uploadId} proposal={ready.proposal} extractions={ready.extractions} onState={onState} saveRef={saveRef} />}
        </div>
      </li>
    </>
  );
}
