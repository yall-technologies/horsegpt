"use client";
import { useState } from "react";
import { createListingAction, enquireAction, updateListingAction } from "./actions";
import { SEXES } from "../domain/community";
import { ActionForm, PhotoField, Select, StateSelect, Submit, TextArea, TextInput } from "./bits";

import { need } from "@core/data/need";
type Page = { id: string; name: string };
type Existing = {
  id: string; kind: string; profile_id: string | null; horse_name: string; breed: string | null; sex: string; age_years: number | null;
  height_hh: number | null; color: string | null; city: string | null; state: string | null; fee_text: string | null; suited_for: string | null; story: string;
};

export function ListingForm({ pages, userId, existing, photoUrl, photoMb }: { pages: Page[]; userId: string; existing?: Existing; photoUrl?: string | null; photoMb: number }) {
  const [kind, setKind] = useState(existing?.kind ?? (pages.length ? "adoption" : "rehoming"));
  return (
    <ActionForm action={existing ? updateListingAction : createListingAction} className="max-w-2xl" label={existing ? "Edit listing" : "New listing"}>
      {existing && <input type="hidden" name="id" value={existing.id} />}
      <fieldset className="grid gap-2">
        <legend className="mb-1.5 font-semibold">Who is listing this horse?</legend>
        <label className="flex min-h-12 cursor-pointer items-center gap-3 rounded-[12px] border border-line px-3 has-[:checked]:border-ink has-[:checked]:bg-soft">
          <input type="radio" name="kind" value="rehoming" checked={kind === "rehoming"} onChange={() => setKind("rehoming")} className="h-5 w-5 accent-[var(--color-teal)]" />
          <span>Me, as the owner (private rehoming)</span>
        </label>
        <label className="flex min-h-12 cursor-pointer items-center gap-3 rounded-[12px] border border-line px-3 has-[:checked]:border-ink has-[:checked]:bg-soft has-[:disabled]:opacity-60">
          <input type="radio" name="kind" value="adoption" checked={kind === "adoption"} onChange={() => setKind("adoption")} disabled={!pages.length} className="h-5 w-5 accent-[var(--color-teal)]" />
          <span>A rescue page I run (for adoption){!pages.length && " – make a rescue page first"}</span>
        </label>
      </fieldset>
      {kind === "adoption" && pages.length > 0 && <Select name="page" label="Rescue page" options={pages.map((p) => [p.id, p.name] as const)} defaultValue={existing?.profile_id ?? need(pages[0], "pages[0]").id} />}
      <TextInput name="horse_name" label="Horse's name" required maxLength={80} defaultValue={existing?.horse_name} />
      <div className="grid gap-4 sm:grid-cols-2">
        <TextInput name="breed" label="Breed" maxLength={60} defaultValue={existing?.breed ?? ""} />
        <Select name="sex" label="Sex" options={SEXES} defaultValue={existing?.sex ?? "unknown"} />
        <TextInput name="age" label="Age in years" inputMode="numeric" maxLength={3} defaultValue={existing?.age_years?.toString() ?? ""} />
        <TextInput name="height" label="Height in hands" inputMode="decimal" maxLength={6} placeholder="15.2" defaultValue={existing?.height_hh?.toString() ?? ""} />
        <TextInput name="color" label="Color" maxLength={40} defaultValue={existing?.color ?? ""} />
        <TextInput name="fee_text" label="Adoption or rehoming fee" maxLength={80} placeholder="$300, or free to a good home" defaultValue={existing?.fee_text ?? ""} />
        <TextInput name="city" label="Town or city" maxLength={80} defaultValue={existing?.city ?? ""} />
        <StateSelect defaultValue={existing?.state} />
      </div>
      <TextInput name="suited_for" label="Best suited for" maxLength={200} placeholder="Trail riding, a confident beginner, a companion" defaultValue={existing?.suited_for ?? ""} />
      <TextArea name="story" label="About this horse" hint="Temperament, health, feet, what they know, and the home they need." required maxLength={3000} rows={6} defaultValue={existing?.story} />
      <PhotoField userId={userId} current={photoUrl} maxMb={photoMb} />
      <Submit pendingText={existing ? "Saving…" : "Listing…"}>{existing ? "Save changes" : "List this horse"}</Submit>
    </ActionForm>
  );
}

export function EnquiryForm({ id, sent, name }: { id: string; sent: string | null; name: string }) {
  return (
    <ActionForm action={enquireAction} label={`Ask about ${name}`}>
      <input type="hidden" name="id" value={id} />
      {sent && <p className="rounded-[12px] border border-line bg-side px-4 py-3 text-[15px]"><span className="font-semibold">You asked:</span> {sent}</p>}
      <TextArea name="message" label={sent ? "Change your message" : `Your message about ${name}`} hint="Your experience, where the horse would live, and what you're looking for." maxLength={1500} rows={4} required defaultValue={sent ?? ""} />
      <Submit pendingText="Sending…">{sent ? "Send again" : "Send"}</Submit>
    </ActionForm>
  );
}
