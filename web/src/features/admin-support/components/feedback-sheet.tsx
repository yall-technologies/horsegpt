"use client";
import { startTransition, useActionState, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import posthog from "posthog-js";
import * as Sentry from "@sentry/nextjs";
import { sendFeedback, type FeedbackState } from "../services/send-feedback-action";
import { supabaseBrowser } from "@core/supabase/client";
import { withoutLocation } from "@core/photos/strip-location";
import { scrubUrl } from "../domain/analytics-core";
import { describeDevice, FEEDBACK_MAX, SHOT_MAX_BYTES, SHOT_TYPES } from "../domain/feedback-core";
import { Button, Icon } from "@core/ui";

// "Send feedback" for the private test: what happened, an optional screenshot, and (added for them) the page,
// device and app version. A bottom sheet on phones, a centered box on laptops. Saved as a support ticket.
const BARE_3 = 3;
export function FeedbackSheet({ open, onClose, version }: { open: boolean; onClose: () => void; version: string }) {
  const box = useRef<HTMLDialogElement>(null);
  const path = usePathname();
  const [s, run, pending] = useActionState<FeedbackState, FormData>(sendFeedback, {});
  const [text, setText] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [shotFailed, setShotFailed] = useState(false);
  const [device, setDevice] = useState("");
  const [sent, setSent] = useState(false);
  const fired = useRef<string | null>(null);
  const page = scrubUrl(path || "/");
  const busy = uploading || pending;

  useEffect(() => {
    const d = box.current;
    if (!d) return;
    if (open && !d.open) {
      d.showModal();
      // The device line is read from this browser when the sheet opens (navigator only exists here).
      setDevice(describeDevice(navigator.userAgent, window.innerWidth, window.innerHeight));
    }
    if (!open && d.open) d.close();
  }, [open]);

  // Sent: tell PostHog and Sentry once, then clear the form.
  useEffect(() => {
    if (s.sentId === undefined || fired.current === s.sentId) return;
    fired.current = s.sentId;
    try { if (posthog.__loaded) posthog.capture("feedback_sent", { has_screenshot: Boolean(file) && !shotFailed, page }); } catch { /* analytics off */ }
    try {
      if (process.env.NEXT_PUBLIC_SENTRY_DSN) Sentry.captureFeedback({ message: text.slice(0, FEEDBACK_MAX), url: page, source: "tester-sheet", tags: { app_version: version } });
    } catch { /* error reporting off */ }
    // Shows the "thanks" view and clears the form once the server says it's saved.
    setSent(true);
    setText(""); setFile(null);
  }, [s.sentId, file, shotFailed, page, text, version]);

  function close() {
    onClose();
    if (sent) { setSent(false); setShotFailed(false); }
  }

  function pick(f: File | null) {
    setFileError(null);
    if (!f) { setFile(null); return; }
    if (!SHOT_TYPES.includes(f.type)) { setFileError("Use a photo or screenshot (JPG, PNG or WebP)."); return; }
    if (f.size > SHOT_MAX_BYTES) { setFileError("That picture is over 10 MB. Pick a smaller one."); return; }
    setFile(f);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy || text.trim().length < BARE_3) return;
    let shotPath = "";
    setShotFailed(false);
    if (file) {
      setUploading(true);
      try {
        const sb = supabaseBrowser();
        const { data } = await sb.auth.getUser();
        if (!data.user) throw new Error("signed out");
        const ext = file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg";
        const p = `${data.user.id}/feedback-${crypto.randomUUID()}.${ext}`;
        const { error } = await sb.storage.from("support").upload(p, await withoutLocation(file), { contentType: file.type, upsert: false });
        if (error) throw error;
        shotPath = p;
      } catch {
        setShotFailed(true); // the words still go; the sheet says the picture didn't
      } finally {
        setUploading(false);
      }
    }
    const fd = new FormData();
    fd.set("text", text); fd.set("page", page); fd.set("screenshot", shotPath);
    fd.set("width", String(window.innerWidth)); fd.set("height", String(window.innerHeight));
    startTransition(() => run(fd));
  }

  return (
    <dialog ref={box} onClose={close} aria-labelledby="fb-title"
      className="m-0 mt-auto max-h-[92dvh] w-full max-w-none overflow-y-auto rounded-t-[20px] border border-line bg-card p-0 text-ink shadow-[var(--shadow-pop)] backdrop:bg-ink/40
        md:m-auto md:max-w-[560px] md:rounded-[20px]">
      <div className="grid gap-5 p-5 pb-[max(20px,env(safe-area-inset-bottom))] md:p-7">
        <div className="flex items-start justify-between gap-3">
          <h2 id="fb-title" className="text-[22px] leading-tight">Send feedback</h2>
          <button type="button" onClick={close} aria-label="Close" className="-mr-2 -mt-2 grid h-12 w-12 place-items-center rounded-[10px] text-muted hover:bg-soft">
            <Icon name="close" size={24} />
          </button>
        </div>
        {sent ? (
          <div role="status" className="grid gap-4">
            <p className="flex items-center gap-2 text-[17px] font-semibold text-ok"><Icon name="check" />Thanks. The HorseGPT team got it.</p>
            {(shotFailed || s.shotDropped) && <p className="notice">Your screenshot didn&rsquo;t upload, but your note was sent. You can send the picture to <a href="mailto:support@horsegpt.com">support@horsegpt.com</a>.</p>}
            <p>We read every note during the test. If we need more, we&rsquo;ll reply in <Link href="/support" onClick={close}>Help and support</Link>.</p>
            <Button variant="primary" onClick={close} className="w-full md:w-auto md:justify-self-start">Close</Button>
          </div>
        ) : (
          <form onSubmit={submit} className="grid gap-5" noValidate>
            <p className="text-muted">Tell us what happened, good or bad. It goes straight to the people building HorseGPT.</p>
            {s.error && <p role="alert" className="error-box">{s.error}</p>}
            <div className="field">
              <label htmlFor="fb-text">What happened?</label>
              <textarea id="fb-text" className="input min-h-36 text-[17px] md:text-base" rows={5} maxLength={FEEDBACK_MAX} value={text}
                onChange={(e) => setText(e.target.value)} aria-describedby="fb-text-hint" />
              <span id="fb-text-hint" className="hint">What you tapped, what you expected, and what you saw. Don&rsquo;t include passwords or card numbers.</span>
            </div>
            <div className="field">
              <span className="label" id="fb-shot-label">Screenshot (optional)</span>
              {file ? (
                <div className="flex min-h-12 items-center gap-3 rounded-[12px] border border-line bg-soft px-3">
                  <Icon name="image" className="text-muted" />
                  <span className="min-w-0 flex-1 truncate">{file.name}</span>
                  <button type="button" onClick={() => pick(null)} className="min-h-12 px-2 font-semibold text-teal underline underline-offset-[3px]">Remove</button>
                </div>
              ) : (
                <label className="inline-flex min-h-12 cursor-pointer items-center justify-center gap-2 justify-self-start rounded-[12px] border-[1.5px] border-line bg-card px-4 font-semibold hover:bg-soft
                  has-[:focus-visible]:outline has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-teal">
                  <Icon name="photo" />Add a screenshot
                  <input type="file" accept={SHOT_TYPES.join(",")} className="sr-only" aria-labelledby="fb-shot-label"
                    onChange={(e) => pick(e.target.files?.[0] ?? null)} />
                </label>
              )}
              {fileError && <span role="alert" className="text-[15px] font-semibold text-error">{fileError}</span>}
            </div>
            <div className="rounded-[12px] border border-line bg-side p-3 text-[15px]">
              <p className="font-semibold">Sent along with your note</p>
              <dl className="mt-1 grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5">
                <dt className="text-muted">Page</dt><dd className="long-text">{page}</dd>
                <dt className="text-muted">Device</dt><dd>{device || "This device"}</dd>
                <dt className="text-muted">App version</dt><dd className="tabular-nums">{version}</dd>
              </dl>
            </div>
            <div className="flex flex-col-reverse gap-3 md:flex-row md:justify-end">
              <Button onClick={close} className="w-full md:w-auto">Cancel</Button>
              <Button type="submit" variant="primary" icon="send" disabled={busy || text.trim().length < BARE_3} className="w-full md:w-auto">
                {uploading ? "Uploading screenshot…" : pending ? "Sending…" : "Send feedback"}
              </Button>
            </div>
          </form>
        )}
      </div>
    </dialog>
  );
}
