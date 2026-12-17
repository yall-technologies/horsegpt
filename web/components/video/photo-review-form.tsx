"use client";
import { useEffect, useId, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icons";
import { Field, Select, TextArea } from "@/components/care/fields";
import { KINDS, type ReviewKind } from "@/lib/vision/kinds";
import { requestReview, shrinkPhoto } from "./media";
import type { HorseOption } from "./video-review-form";

// Hoof, saddle, conformation, body condition, breed and markings: guided photo slots, the horse, a
// question, then ONE AI call with the photos (made smaller on the phone first).
export function PhotoReviewForm({ kind, horses, defaultHorse, askHorse = true }: { kind: Exclude<ReviewKind, "ride" | "gait">; horses: HorseOption[]; defaultHorse?: string; askHorse?: boolean }) {
  const router = useRouter();
  const id = useId();
  const info = KINDS[kind];
  const slots = info.slots ?? [];
  const [files, setFiles] = useState<Record<string, File | null>>({});
  const [previews, setPreviews] = useState<Record<string, string>>({});
  const [horse, setHorse] = useState(askHorse ? (defaultHorse ?? horses[0]?.id ?? "") : "");
  const [question, setQuestion] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => () => { for (const u of Object.values(previews)) URL.revokeObjectURL(u); }, [previews]);
  // A photo picked before the page finished loading (slow phone) still counts.
  const formRef = useRef<HTMLFormElement>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    for (const s of slots) {
      const f = (formRef.current?.querySelector(`[data-slot="${s.key}"]`) as HTMLInputElement | null)?.files?.[0];
      if (f) pick(s.key, f);
    }
    setReady(true); // eslint-disable-line react-hooks/set-state-in-effect -- runs once after the page loads
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  function pick(key: string, f: File | undefined) {
    setError(null);
    if (f && !f.type.startsWith("image/") && !/\.(jpe?g|png|webp|heic|heif)$/i.test(f.name)) { setError("Pick a photo (JPEG, PNG or HEIC)."); return; }
    setFiles((x) => ({ ...x, [key]: f ?? null }));
    setPreviews((x) => {
      const next = { ...x };
      if (next[key]) URL.revokeObjectURL(next[key]);
      if (f) next[key] = URL.createObjectURL(f); else delete next[key];
      return next;
    });
  }

  const chosen = slots.filter((s) => files[s.key]);
  const missing = slots.find((s) => s.required && !files[s.key]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (missing) { setError(`Add the ${missing.label.toLowerCase()} photo first.`); return; }
    setBusy(true);
    try {
      const images = [];
      for (const s of chosen) images.push({ data: await shrinkPhoto(files[s.key]!), atMs: null, label: s.label });
      const { id: reviewId } = await requestReview({ kind, animalId: horse || null, question: question.trim() || undefined, images });
      router.push(`/video/review/${reviewId}`);
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <form ref={formRef} onSubmit={submit} className="grid gap-5" aria-busy={busy} data-ready={ready || undefined}>
      {info.guide.length > 0 && (
        <p className="rounded-[14px] border border-line bg-side p-4 text-[15px]">{info.guide.join(" ")}</p>
      )}
      <ul className="grid gap-3 md:grid-cols-3">
        {slots.map((s) => (
          <li key={s.key} className="grid content-start gap-2 rounded-[16px] border border-line bg-card p-3">
            <label htmlFor={`${id}-${s.key}`} className="font-semibold">{s.label}</label>
            <p id={`${id}-${s.key}-tip`} className="text-[14px] text-muted">{s.tip}</p>
            {previews[s.key] ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={previews[s.key]} alt={`Your ${s.label.toLowerCase()} photo`} className="aspect-[4/3] w-full rounded-[12px] object-cover" />
            ) : (
              <span aria-hidden="true" className="grid aspect-[4/3] place-items-center rounded-[12px] border border-dashed border-line text-muted"><Icon name="camera" size={28} /></span>
            )}
            <input id={`${id}-${s.key}`} data-slot={s.key} type="file" accept="image/*" aria-describedby={`${id}-${s.key}-tip`} disabled={busy}
              onChange={(e) => pick(s.key, e.target.files?.[0])}
              className="input min-h-12 py-2 text-[15px] file:mr-2 file:rounded-[10px] file:border file:border-line file:bg-soft file:px-3 file:py-1.5 file:font-semibold" />
          </li>
        ))}
      </ul>

      <div className="grid gap-4 md:grid-cols-2">
        {askHorse && (
          <Field label="Horse" htmlFor={`${id}-horse`} hint={horses.length ? "The result is kept on this horse." : "Add a horse to keep results on its record."}>
            <Select id={`${id}-horse`} value={horse} onChange={(e) => setHorse(e.target.value)} disabled={busy}>
              <option value="">No horse picked</option>
              {horses.map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}
            </Select>
          </Field>
        )}
        <Field label="Anything you want to know? (optional)" htmlFor={`${id}-q`}>
          <TextArea id={`${id}-q`} value={question} maxLength={400} onChange={(e) => setQuestion(e.target.value)} disabled={busy} className="min-h-14" />
        </Field>
      </div>

      {error && (
        <p role="alert" className="flex items-start gap-2 rounded-[12px] border border-[#E7B8B1] bg-error-soft px-3 py-2">
          <Icon name="alert" className="mt-0.5 shrink-0 text-error" />{error}
        </p>
      )}
      {busy && (
        <p role="status" aria-live="polite" className="flex items-center gap-2 rounded-[14px] border border-line bg-card p-4 font-semibold">
          <span className="h-3 w-3 animate-pulse rounded-full bg-teal" aria-hidden="true" />The AI is looking at {chosen.length} photo{chosen.length === 1 ? "" : "s"}. This takes about 15 seconds…
        </p>
      )}
      <div>
        <Button type="submit" variant="primary" icon="eye" disabled={busy || chosen.length === 0}>{kind === "markings" ? "Describe and match" : "Look at my photos"}</Button>
      </div>
    </form>
  );
}
