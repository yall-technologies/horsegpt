import type { Metadata } from "next";
import Link from "next/link";
import { Card, EmptyState, Icon, PageHeader } from "@core/ui";
import { MEMBER_FIELDS, type FieldLevel } from "../../config/fields";
import { myCircleHides, myFieldPicks, myPostAudience, myPrefs, personPageDefault } from "../prefs-data";
import { CircleHideButton, FieldsForm, PrefsForm } from "../social-forms";
import { LoadFailed } from "../../posts/states";

export const settingsSocialMetadata: Metadata = { title: "Social settings" };

// C19 Corral settings: set once. Starting values are the Admin Studio defaults (all Public).
export async function SettingsSocialScreen() {
  const [audience, prefs, picks, fallback, hides] = await Promise.all([myPostAudience(), myPrefs(), myFieldPicks(), personPageDefault(), myCircleHides()]);
  if (prefs.state === "missing") return <EmptyState icon="settings" title="Social settings aren't switched on yet" body="Nothing to do now." />;
  if (prefs.state === "error") return <LoadFailed what="your settings" href="/settings/social" />;
  const levels: Record<string, FieldLevel> = Object.fromEntries(MEMBER_FIELDS.map((f) => [f.key, fallback]));
  for (const p of picks.rows) levels[p.field_key] = p.level;
  const share = prefs.rows[0]?.share_on_follow ?? true;
  return (
    <div className="mx-auto grid max-w-[680px] gap-6">
      <PageHeader title="Social settings" sub="Set these once. Everything starts Public; change only what you want." />
      <Card><h2 className="mb-3 text-[18px]">Posts and follows</h2><PrefsForm audience={audience} share={share} /></Card>
      <Card><h2 className="mb-1 text-[18px]">Who sees each part of my page</h2>
        <p className="mb-3 text-[14.5px] text-muted">Facts from public records (results, registries) always show.</p>
        <FieldsForm levels={levels} />
      </Card>
      <Card>
        <h2 className="mb-1 text-[18px]">Hidden from my circle</h2>
        <p className="mb-3 text-[14.5px] text-muted">They aren&rsquo;t told. They stop seeing your Followers-only posts and aren&rsquo;t suggested to you.</p>
        {hides.state === "error" ? <LoadFailed what="this list" href="/settings/social" /> : hides.rows.length === 0 ? <p>Nobody is hidden.</p> : (
          <ul className="grid gap-2" aria-label="People hidden from your circle">
            {hides.rows.map((h) => (
              <li key={h.user_id} className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold">{h.name ?? "Member"}</span>
                <CircleHideButton userId={h.user_id} hidden name={h.name ?? "this member"} />
              </li>
            ))}
          </ul>
        )}
      </Card>
      <Link href="/settings/contact" className="inline-flex min-h-12 items-center gap-1 font-semibold">Who has my contact<Icon name="chevronRight" size={18} /></Link>
    </div>
  );
}
