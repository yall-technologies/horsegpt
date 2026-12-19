"use client";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useActionState, useEffect, useMemo, useRef, useState } from "react";
import { saveAdAction, writeAdAction, type AdState } from "@/app/(app)/market/actions";
import { supabaseBrowser } from "@core/supabase/client";
import { Badge, Button, Icon, buttonClass, cx } from "@core/ui";
import { Field, Select, TextArea, TextInput } from "@/components/care/fields";
import { US_STATES } from "@core/config/states";
import {
  AD_MAX, BREEDS, DETAIL_FIELDS, DISCIPLINES, KIND_LABEL, PHOTO_BYTES, PHOTO_MAX, PRICE_MODE_LABEL, SEXES, factsLine, isHorseKind, perMonth,
  placeLine, priceLabel, priceModesFor, priceToCents, readDetails, safeFileName, type AdFacts, type Kind,
} from "@/lib/market/core";

export type AdValues = {
  title: string; description: string; price: string; price_mode: string; breed: string; sex: string; color: string; foal_year: string; height: string;
  disciplines: string[]; sire: string; dam: string; city: string; state: string; video_url: string; share_records: boolean; animal_id: string;
  registry_horse_id: string; profile_id: string; details: Record<string, unknown>;
};
export type ExistingPhoto = { path: string; url: string | null };
type NewPhoto = { key: string; file: File; url: string };

const BLANK: AdValues = { title: "", description: "", price: "", price_mode: "", breed: "", sex: "", color: "", foal_year: "", height: "", disciplines: [],
  sire: "", dam: "", city: "", state: "", video_url: "", share_records: false, animal_id: "", registry_horse_id: "", profile_id: "", details: {} };

// Phone photos are big: shrink to 2000 px JPEG in the browser before sending, so posting stays quick on a weak signal.
async function shrink(f: File): Promise<File> {
  if (!/^image\/(jpeg|png|webp)$/.test(f.type) || f.size < 1_200_000) return f;
  try {
    const bmp = await createImageBitmap(f);
    const k = Math.min(1, 2000 / Math.max(bmp.width, bmp.height));
    const c = document.createElement("canvas");
    c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
    c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
    const blob = await new Promise<Blob | null>((ok) => c.toBlob(ok, "image/jpeg", 0.85));
    return blob ? new File([blob], f.name.replace(/\.\w+$/, "") + ".jpg", { type: "image/jpeg" }) : f;
  } catch {
    return f;
  }
}

export function AdForm({ kind, userId, listingId, newId, values, photos, horses, profiles, fromHorse, autoWrite, priceNote }: {
  kind: Kind; userId: string; listingId: string | null; newId: string; values?: Partial<AdValues>; photos?: ExistingPhoto[];
  horses: { id: string; name: string }[]; profiles: { id: string; name: string }[]; fromHorse?: string | null; autoWrite?: boolean; priceNote?: string | null;
}) {
  const v = { ...BLANK, ...values };
  const horse = isHorseKind(kind);
  const router = useRouter();
  const form = useRef<HTMLFormElement>(null);
  const [kept, setKept] = useState<ExistingPhoto[]>(photos ?? []);
  const [added, setAdded] = useState<NewPhoto[]>([]);
  const [photoNote, setPhotoNote] = useState<string | null>(null);
  const [mode, setMode] = useState(v.price_mode || priceModesFor(kind)[0]);
  const [desc, setDesc] = useState(v.description);
  const [writing, setWriting] = useState(false);
  const [writeNote, setWriteNote] = useState<string | null>(null);
  const [preview, setPreview] = useState<null | { title: string; price: string; facts: string; place: string }>(null);
  const [sending, setSending] = useState<string | null>(null);
  const id = listingId ?? newId;

  useEffect(() => () => added.forEach((p) => URL.revokeObjectURL(p.url)), [added]);

  const [state, run, pending] = useActionState(async (prev: AdState, fd: FormData): Promise<AdState> => {
    // 1. Photos go straight to the member's private folder for this ad.
    if (added.length) {
      try {
        const sb = supabaseBrowser();
        for (const [i, p] of added.entries()) {
          setSending(`Sending photo ${i + 1} of ${added.length}…`);
          const small = await shrink(p.file);
          const path = `${userId}/${id}/${Date.now() % 1_000_000}-${i}-${safeFileName(small.name)}`;
          const { error } = await sb.storage.from("listings").upload(path, small, { contentType: small.type || "image/jpeg", upsert: true });
          if (error) {
            setSending(null);
            return { message: /not found/i.test(error.message) ? "Photo storage isn't switched on yet, so the ad wasn't saved. Try Save draft without photos." : `"${p.file.name}" didn't upload. Check your signal and try again.` };
          }
          fd.append("photo_path", path);
        }
      } catch {
        setSending(null);
        return { message: "The photos didn't upload. Check your signal and try again." };
      }
    }
    setSending("Saving the ad…");
    const r = await saveAdAction(prev, fd);
    setSending(null);
    return r;
  }, null);
  const err = state?.errors ?? {};
  const msgRef = useRef<HTMLDivElement>(null);
  useEffect(() => { if (state?.message) { msgRef.current?.focus(); msgRef.current?.scrollIntoView({ block: "start" }); } }, [state]);
  const busy = pending || Boolean(sending);

  const facts = (): AdFacts => {
    const fd = new FormData(form.current!);
    const s = (k: string) => String(fd.get(k) ?? "").trim();
    return { kind, title: s("title"), breed: s("breed"), sex: s("sex"), color: s("color"), foal_year: s("foal_year"), height: s("height"),
      disciplines: fd.getAll("disciplines").map(String), sire: s("sire"), dam: s("dam"), city: s("city"), state: s("state"), notes: desc.slice(0, 1500),
      details: readDetails(kind, s) };
  };

  const write = async () => {
    setWriting(true);
    setWriteNote(null);
    try {
      const r = await writeAdAction(facts());
      if (r.ok) setDesc(r.text);
      setWriteNote(r.note);
    } catch {
      setWriteNote("Writing didn't work just now. Type the description yourself, or try again.");
    }
    setWriting(false);
  };

  const showPreview = () => {
    const f = facts();
    const fd = new FormData(form.current!);
    setPreview({ title: f.title || "Your title", price: priceLabel(priceToCents(String(fd.get("price") ?? "")), mode, kind),
      facts: factsLine({ kind, foal_year: Number(f.foal_year) || null, sex: f.sex, breed: f.breed }), place: placeLine({ city: f.city, state: f.state }) });
  };

  const pick = (list: FileList | null) => {
    if (!list) return;
    const room = PHOTO_MAX - kept.length - added.length;
    const files = [...list].filter((f) => f.size <= PHOTO_BYTES * 2);
    setPhotoNote(files.length < list.length ? "Some files were too big to add." : files.length > room ? `Only ${PHOTO_MAX} photos per ad; the first ${Math.max(room, 0)} were added.` : null);
    setAdded((a) => [...a, ...files.slice(0, Math.max(room, 0)).map((file) => ({ key: `${file.name}-${file.size}-${Math.random()}`, file, url: URL.createObjectURL(file) }))]);
  };

  // "Sell Dobe": the ad writes itself on arrival, from the horse's facts. The member reads it, adds photos and posts.
  const wrote = useRef(false);
  useEffect(() => {
    if (!autoWrite || wrote.current || !form.current) return;
    wrote.current = true;
    void write();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const cover = kept[0]?.url ?? added[0]?.url ?? null;
  const priceNeeded = mode !== "call" && mode !== "free";
  const yearNow = useMemo(() => new Date().getFullYear(), []);

  return (
    <form ref={form} action={run} noValidate className="grid gap-5" aria-describedby={state?.message ? "ad-msg" : undefined}>
      <input type="hidden" name="kind" value={kind} />
      {listingId ? <input type="hidden" name="id" value={listingId} /> : <input type="hidden" name="new_id" value={newId} />}
      <input type="hidden" name="animal_id" value={v.animal_id} />
      <input type="hidden" name="registry_horse_id" value={v.registry_horse_id} />
      {kept.map((p) => <input key={p.path} type="hidden" name="keep_photo" value={p.path} />)}

      {state?.message && (
        <div id="ad-msg" ref={msgRef} tabIndex={-1} role="alert" className="error-box scroll-mt-4">
          <p className="font-semibold">{state.message}</p>
          {Object.keys(err).length > 0 && <ul className="mt-1 list-disc pl-5">{Object.entries(err).map(([k, m]) => <li key={k}><a href={`#ad-${k}`} className="underline">{m}</a></li>)}</ul>}
        </div>
      )}

      {!listingId && !["tack", "property", "equipment"].includes(kind) && (
        <p className="rounded-[12px] border border-gold-line bg-gold-soft px-3.5 py-3 text-[15.5px]">
          <span className="font-semibold">To post this ad you need:</span> at least one photo, the state it is in, and a price (or Call for price). You can save a draft without them.
        </p>
      )}

      {horse && !listingId && horses.length > 0 && (
        <section aria-labelledby="from-h" className="grid gap-2 rounded-[16px] border border-line bg-side p-4">
          <h2 id="from-h" className="text-[17px]">Start from one of your horses</h2>
          <p className="text-[15px] text-muted">Fills in the name, breed, age, sire and dam. You can change anything.</p>
          <Field label="Your horse" htmlFor="from-horse">
            <Select id="from-horse" defaultValue={fromHorse ?? ""} onChange={(e) => router.push(`/market/new?kind=${kind}${e.target.value ? `&horse=${e.target.value}` : ""}`)}>
              <option value="">Pick a horse…</option>
              {horses.map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}
            </Select>
          </Field>
        </section>
      )}

      <section aria-labelledby="photos-h" className="grid gap-3">
        <h2 id="photos-h" className="text-[19px]">Photos</h2>
        <p className="text-[15px] text-muted" id="ad-photos-hint">The first photo is the cover. Clear side shots in good light sell best. Up to {PHOTO_MAX}.</p>
        {(kept.length > 0 || added.length > 0) && (
          <ul className="grid grid-cols-3 gap-2 md:grid-cols-4" aria-label="Photos in this ad">
            {kept.map((p, i) => (
              <li key={p.path} className="relative">
                <div className="relative aspect-square overflow-hidden rounded-[12px] bg-soft">
                  {p.url ? <Image src={p.url} alt={`Photo ${i + 1}`} fill sizes="160px" className="object-cover" /> : <span className="grid h-full place-items-center text-muted"><Icon name="photo" /></span>}
                </div>
                {i === 0 && <span className="absolute left-1.5 top-1.5"><Badge>Cover</Badge></span>}
                <button type="button" onClick={() => setKept((k) => k.filter((x) => x.path !== p.path))} className="absolute right-1 top-1 grid h-11 w-11 place-items-center rounded-full bg-card/95 text-ink shadow-sm" aria-label={`Remove photo ${i + 1}`}><Icon name="close" size={18} /></button>
              </li>
            ))}
            {added.map((p, i) => (
              <li key={p.key} className="relative">
                <div className="relative aspect-square overflow-hidden rounded-[12px] bg-soft">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={p.url} alt={`New photo ${i + 1}: ${p.file.name}`} className="h-full w-full object-cover" />
                </div>
                {kept.length === 0 && i === 0 && <span className="absolute left-1.5 top-1.5"><Badge>Cover</Badge></span>}
                <button type="button" onClick={() => setAdded((a) => a.filter((x) => x.key !== p.key))} className="absolute right-1 top-1 grid h-11 w-11 place-items-center rounded-full bg-card/95 text-ink shadow-sm" aria-label={`Remove ${p.file.name}`}><Icon name="close" size={18} /></button>
              </li>
            ))}
          </ul>
        )}
        <label id="ad-photos" className={buttonClass("secondary", "md", "cursor-pointer justify-self-start has-[:focus-visible]:outline has-[:focus-visible]:outline-2")}>
          <Icon name="camera" />{kept.length + added.length ? "Add more photos" : "Add photos"}
          <input type="file" accept="image/*" multiple className="sr-only" aria-describedby="ad-photos-hint" onChange={(e) => { pick(e.target.files); e.target.value = ""; }} />
        </label>
        {(photoNote || err.photos) && <p role="alert" className="font-semibold text-error">{err.photos ?? photoNote}</p>}
      </section>

      <section aria-labelledby="about-h" className="grid gap-4">
        <h2 id="about-h" className="text-[19px]">About the {horse ? "horse" : KIND_LABEL[kind].toLowerCase()}</h2>
        <Field label={horse ? "Title (the horse's name works well)" : "Title"} htmlFor="ad-title">
          <TextInput id="ad-title" name="title" defaultValue={v.title} maxLength={120} required aria-invalid={Boolean(err.title)} aria-describedby={err.title ? "ad-title-err" : undefined} />
          {err.title && <p id="ad-title-err" className="font-semibold text-error">{err.title}</p>}
        </Field>
        {horse && (
          <div className="grid gap-4 md:grid-cols-2">
            <Field label="Breed" htmlFor="ad-breed">
              <TextInput id="ad-breed" name="breed" list="breeds" defaultValue={v.breed} maxLength={40} />
              <datalist id="breeds">{BREEDS.map((b) => <option key={b} value={b} />)}</datalist>
            </Field>
            <Field label="Sex" htmlFor="ad-sex">
              <Select id="ad-sex" name="sex" defaultValue={v.sex.toLowerCase()}>
                <option value="">Pick one</option>{SEXES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
              </Select>
            </Field>
            <Field label="Color" htmlFor="ad-color"><TextInput id="ad-color" name="color" defaultValue={v.color} maxLength={30} /></Field>
            <Field label="Year foaled" htmlFor="ad-foal_year">
              <TextInput id="ad-foal_year" name="foal_year" inputMode="numeric" defaultValue={v.foal_year} placeholder={String(yearNow - 8)} aria-invalid={Boolean(err.foal_year)} aria-describedby={err.foal_year ? "ad-fy-err" : undefined} />
              {err.foal_year && <p id="ad-fy-err" className="font-semibold text-error">{err.foal_year}</p>}
            </Field>
            <Field label="Height in hands (optional)" htmlFor="ad-height">
              <TextInput id="ad-height" name="height" inputMode="decimal" defaultValue={v.height} placeholder="14.3" aria-invalid={Boolean(err.height)} aria-describedby={err.height ? "ad-h-err" : undefined} />
              {err.height && <p id="ad-h-err" className="font-semibold text-error">{err.height}</p>}
            </Field>
            <div className="hidden md:block" />
            <Field label="Sire" htmlFor="ad-sire"><TextInput id="ad-sire" name="sire" defaultValue={v.sire} maxLength={80} /></Field>
            <Field label="Dam" htmlFor="ad-dam"><TextInput id="ad-dam" name="dam" defaultValue={v.dam} maxLength={80} /></Field>
          </div>
        )}
        {horse && (
          <fieldset className="grid gap-2">
            <legend className="mb-1 font-semibold">Disciplines</legend>
            <div className="flex flex-wrap gap-2">
              {DISCIPLINES.map((d) => (
                <label key={d} className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full border-[1.5px] border-line bg-card px-4 text-[15px] font-medium has-[:checked]:border-teal has-[:checked]:bg-teal-soft has-[:focus-visible]:outline has-[:focus-visible]:outline-2">
                  <input type="checkbox" name="disciplines" value={d} defaultChecked={v.disciplines.includes(d)} className="h-4 w-4 accent-[var(--color-teal)]" />{d}
                </label>
              ))}
            </div>
          </fieldset>
        )}
        {(DETAIL_FIELDS[kind] ?? []).length > 0 && (
          <div className="grid gap-4 md:grid-cols-2">
            {(DETAIL_FIELDS[kind] ?? []).map((d) => {
              const fid = `ad-d-${d.key}`;
              const cur = v.details[d.key];
              return (
                <Field key={d.key} label={d.label} htmlFor={fid} hint={d.hint}>
                  {d.type === "select" ? (
                    <Select id={fid} name={`d_${d.key}`} defaultValue={String(cur ?? "")}><option value="">Pick one</option>{d.options!.map((o) => <option key={o} value={o}>{o}</option>)}</Select>
                  ) : d.type === "yesno" ? (
                    <Select id={fid} name={`d_${d.key}`} defaultValue={cur === true ? "yes" : cur === false ? "no" : ""}><option value="">Pick one</option><option value="yes">Yes</option><option value="no">No</option></Select>
                  ) : (
                    <TextInput id={fid} name={`d_${d.key}`} defaultValue={cur == null ? "" : String(cur)} inputMode={d.type === "number" ? "decimal" : undefined} maxLength={d.max ?? 120} aria-describedby={d.hint ? `${fid}-hint` : undefined} />
                  )}
                </Field>
              );
            })}
          </div>
        )}
      </section>

      <section aria-labelledby="price-h" className="grid gap-3">
        <h2 id="price-h" className="text-[19px]">{kind === "rehome" ? "Adoption fee" : perMonth(kind) ? "Monthly price" : "Price"}</h2>
        <fieldset className="grid gap-2" id="ad-price_mode">
          <legend className="sr-only">How the price works</legend>
          <div className="flex flex-wrap gap-2">
            {priceModesFor(kind).map((m) => (
              <label key={m} className="inline-flex min-h-12 cursor-pointer items-center gap-2 rounded-[12px] border-[1.5px] border-line bg-card px-4 font-semibold has-[:checked]:border-teal has-[:checked]:bg-teal-soft has-[:focus-visible]:outline has-[:focus-visible]:outline-2">
                <input type="radio" name="price_mode" value={m} checked={mode === m} onChange={() => setMode(m)} className="h-4 w-4 accent-[var(--color-teal)]" />{PRICE_MODE_LABEL[m]}
              </label>
            ))}
          </div>
        </fieldset>
        {priceNeeded && (
          <Field label={mode === "auction" ? "Opening bid in dollars" : perMonth(kind) ? "Dollars a month" : "Price in dollars"} htmlFor="ad-price">
            <TextInput id="ad-price" name="price" inputMode="decimal" defaultValue={v.price} placeholder={kind === "tack" ? "850" : "12500"} className="md:max-w-xs" aria-invalid={Boolean(err.price)} aria-describedby={err.price ? "ad-price-err" : undefined} />
            {err.price && <p id="ad-price-err" className="font-semibold text-error">{err.price}</p>}
          </Field>
        )}
        {priceNote && <p role="note" className="text-[15px]">{priceNote}</p>}
        {kind === "rehome" && <p className="text-[15px] text-muted">Rehoming ads are never auctioned. Ask every home the questions that matter to you before the horse leaves.</p>}
        <p className="text-[15px] text-muted">HorseGPT doesn&rsquo;t take payment; buyers pay you directly.</p>
      </section>

      <section aria-labelledby="where-h" className="grid gap-4 md:grid-cols-2">
        <h2 id="where-h" className="text-[19px] md:col-span-2">Where</h2>
        <Field label="Town (optional)" htmlFor="ad-city"><TextInput id="ad-city" name="city" defaultValue={v.city} maxLength={60} autoComplete="address-level2" /></Field>
        <Field label="State" htmlFor="ad-state">
          <Select id="ad-state" name="state" defaultValue={v.state} aria-invalid={Boolean(err.state)} aria-describedby={err.state ? "ad-state-err" : undefined}>
            <option value="">Pick a state</option>{US_STATES.map(([c, n]) => <option key={c} value={c}>{n}</option>)}
          </Select>
          {err.state && <p id="ad-state-err" className="font-semibold text-error">{err.state}</p>}
        </Field>
      </section>

      <section aria-labelledby="desc-h" className="grid gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <h2 id="desc-h" className="flex-1 text-[19px]">Description</h2>
          <Button size="sm" variant="secondary" icon="pencil" onClick={write} disabled={writing} aria-describedby="write-note">{writing ? "Writing…" : desc ? "Rewrite my ad" : "Write my ad"}</Button>
        </div>
        <Field label="What buyers should know" htmlFor="ad-description" hint={`Type notes and tap Write my ad, or write it yourself. Up to ${AD_MAX.toLocaleString()} letters from the writer, 5,000 in all.`}>
          <TextArea id="ad-description" name="description" value={desc} onChange={(e) => setDesc(e.target.value)} rows={7} maxLength={5000} aria-describedby="ad-description-hint" />
        </Field>
        <p id="write-note" role="status" aria-live="polite" className={cx(!writeNote && "sr-only", "text-[15px] text-muted")}>{writeNote ?? ""}</p>
        <Field label="Video link (optional)" htmlFor="ad-video_url" hint="A YouTube or Vimeo link starting with https://">
          <TextInput id="ad-video_url" name="video_url" type="url" defaultValue={v.video_url} aria-invalid={Boolean(err.video_url)} aria-describedby="ad-video_url-hint" />
          {err.video_url && <p className="font-semibold text-error">{err.video_url}</p>}
        </Field>
        {horse && (
          <label className="flex min-h-12 cursor-pointer items-start gap-3 rounded-[12px] border border-line bg-card p-3">
            <input type="checkbox" name="share_records" value="yes" defaultChecked={v.share_records} className="mt-1 h-5 w-5 accent-[var(--color-teal)]" />
            <span><span className="block font-semibold">Share this horse&rsquo;s records with buyers</span>
              <span className="block text-[15px] text-muted">Buyers see the list of vet, X-ray and health records you keep for this horse on HorseGPT. Pre-purchase questions get easier.</span></span>
          </label>
        )}
        {profiles.length > 0 && (
          <Field label="Show the ad under" htmlFor="ad-profile" hint="Your farm or business page name shows as the seller.">
            <Select id="ad-profile" name="profile_id" defaultValue={v.profile_id} aria-describedby="ad-profile-hint">
              <option value="">Just me (Member number)</option>{profiles.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </Select>
          </Field>
        )}
      </section>

      {preview && (
        <section aria-labelledby="preview-h" className="grid gap-3 rounded-[16px] border border-line bg-side p-4">
          <h2 id="preview-h" className="text-[17px]">How buyers see it</h2>
          <div className="grid max-w-sm overflow-hidden rounded-[16px] border border-line bg-card">
            <div className="relative aspect-[4/3] bg-soft">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {cover ? <img src={cover} alt="" className="h-full w-full object-cover" /> : <span className="grid h-full place-items-center text-muted"><Icon name="photo" size={32} /></span>}
            </div>
            <div className="grid gap-1 p-4">
              <p className="text-[13px] font-semibold uppercase tracking-wide text-muted">{KIND_LABEL[kind]}</p>
              <p className="text-[17px] font-semibold long-text">{preview.title}</p>
              <p className="text-[17px] font-bold">{preview.price}</p>
              {preview.facts && <p className="text-[15px] text-muted">{preview.facts}</p>}
              {preview.place && <p className="text-[15px] text-muted">{preview.place}</p>}
            </div>
          </div>
          {desc && <p className="max-w-prose whitespace-pre-line text-[15px]">{desc.slice(0, 400)}{desc.length > 400 ? "…" : ""}</p>}
        </section>
      )}

      <Button variant="secondary" onClick={showPreview} disabled={busy} icon="eye" className="justify-self-start">{preview ? "Update the preview" : "Preview how buyers see it"}</Button>

      <div className="sticky bottom-0 z-10 -mx-4 grid gap-2 border-t border-line bg-card px-4 py-2.5 md:static md:mx-0 md:border-0 md:bg-transparent md:p-0">
        {sending && <p role="status" className="text-[15px] font-semibold">{sending}</p>}
        <div className="flex flex-wrap items-center gap-2">
          <Button type="submit" variant="secondary" name="intent" value="draft" disabled={busy} className="shrink-0">Save draft</Button>
          <Button type="submit" variant="primary" name="intent" value="publish" disabled={busy} icon="check" className="flex-1 md:flex-none">{busy ? "Saving…" : listingId ? "Save and publish" : "Publish ad"}</Button>
          {listingId && <Link href={`/market/${listingId}`} className="hidden min-h-12 items-center px-2 font-semibold md:inline-flex">Cancel</Link>}
        </div>
      </div>
    </form>
  );
}
