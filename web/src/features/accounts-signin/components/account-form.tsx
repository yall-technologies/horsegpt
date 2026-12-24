"use client";
import { useActionState, useState } from "react";
import Image from "next/image";
import { saveAccount, type AState } from "../actions/save-account";
import { supabaseBrowser } from "@core/supabase/client";
import { withoutLocation } from "@core/photos/strip-location";
import { US_STATES } from "@core/config/states";

const BARE_5 = 5;
const BARE_1024 = 1024;
const ROLES: [string, string][] = [["rider", "Rider"], ["trainer", "Trainer"], ["owner", "Horse owner"], ["breeder", "Breeder"], ["producer", "Event producer"], ["farm", "Farm or ranch"], ["business", "Business"], ["fan", "Fan"]];

type Acc = { userId: string; first_name: string; last_name: string; city: string | null; residence_state: string | null; roles: string[]; photoUrl: string | null };

export function AccountForm({ acc, welcome }: { acc: Acc; welcome: boolean }) {
  const [s, action, pending] = useActionState<AState, FormData>(saveAccount, {});
  const [photoPath, setPhotoPath] = useState("");
  const [preview, setPreview] = useState<string | null>(acc.photoUrl);
  const [upErr, setUpErr] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);

  async function upload(file: File) {
    setUpErr(null);
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) return setUpErr("Use a JPG, PNG or WebP photo.");
    if (file.size > BARE_5 * BARE_1024 * BARE_1024) return setUpErr("Photos can be up to 5 MB.");
    setUploading(true);
    const ext = file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg";
    const path = `${acc.userId}/profile-${Date.now()}.${ext}`;
    const { error } = await supabaseBrowser().storage.from("photos").upload(path, await withoutLocation(file), { contentType: file.type, upsert: false });
    setUploading(false);
    if (error) return setUpErr("The photo didn't upload. Check your signal and try again.");
    setPhotoPath(path);
    setPreview(URL.createObjectURL(file));
  }

  return (
    <form action={action} className="grid gap-4 max-w-xl" noValidate>
      {welcome && <input type="hidden" name="welcome" value="1" />}
      <input type="hidden" name="photo_path" value={photoPath} />
      {s.error && <p role="alert" className="error-box">{s.error}</p>}
      {s.saved && <p role="status" className="notice">Saved.</p>}
      <div className="flex items-center gap-4">
        {preview ? <Image src={preview} alt="Your profile photo" width={88} height={88} unoptimized className="h-22 w-22 rounded-full object-cover border border-line" />
          : <div aria-hidden="true" className="h-22 w-22 rounded-full bg-sand border border-line grid place-items-center text-2xl font-bold text-muted">{acc.first_name[0]}{acc.last_name[0]}</div>}
        <div className="field min-w-0 flex-1">
          <label htmlFor="photo">Profile photo</label>
          <input id="photo" type="file" accept="image/jpeg,image/png,image/webp" className="min-h-11 w-full min-w-0 max-w-full"
            onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} aria-describedby="photo-hint" />
          <span id="photo-hint" className="hint">{uploading ? "Uploading…" : "JPG, PNG or WebP, up to 5 MB. Members can see it."}</span>
          {upErr && <span role="alert" className="text-error font-semibold">{upErr}</span>}
        </div>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="field"><label htmlFor="first_name">First name</label>
          <input id="first_name" name="first_name" className="input" defaultValue={acc.first_name} maxLength={60} required autoComplete="given-name" /></div>
        <div className="field"><label htmlFor="last_name">Last name</label>
          <input id="last_name" name="last_name" className="input" defaultValue={acc.last_name} maxLength={60} required autoComplete="family-name" /></div>
        <div className="field"><label htmlFor="city">Town or city</label>
          <input id="city" name="city" className="input" defaultValue={acc.city ?? ""} maxLength={80} autoComplete="address-level2" /></div>
        <div className="field"><label htmlFor="state">State</label>
          <select id="state" name="state" className="input" defaultValue={acc.residence_state ?? ""}>
            <option value="">Outside the US, or prefer not to say</option>
            {US_STATES.map(([c, n]) => <option key={c} value={c}>{n}</option>)}
          </select></div>
      </div>
      <fieldset className="grid gap-2">
        <legend className="label">What do you do with horses? Pick any.</legend>
        <div className="grid grid-cols-2 gap-2">
          {ROLES.map(([v, l]) => (
            <label key={v} className="flex items-center gap-2 min-h-11">
              <input type="checkbox" name="roles" value={v} defaultChecked={acc.roles.includes(v)} className="h-5 w-5 accent-teal" /> {l}
            </label>
          ))}
        </div>
      </fieldset>
      <button className="btn btn-primary justify-self-start" disabled={pending || uploading}>{pending ? "Saving…" : welcome ? "Save and start chatting" : "Save changes"}</button>
    </form>
  );
}
