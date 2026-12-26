import Link from "next/link";
import { getMe, supabaseServer } from "@core/supabase/server";
import { AccountForm } from "./account-form";
import { CopyButton } from "@core/ui/copy-button";
import { EntityShell } from "@core/ui";
import { aiNotesOn } from "@features/chat-ai/server";
import { BlockButton } from "@features/trust-safety";
import { AiTrainingForm } from "./ai-training-form";
import { LookLangForm } from "./look-lang";
import { asLang, asLook } from "@core/i18n";
import { getLang, getLook, getT } from "@core/i18n/server";
import { UnitsSwitch } from "@/components/tools/units-switch";
import { getUnits } from "@/lib/data/tools";
import { CellNumber } from "./cell-number";
import { phoneSignInOn } from "../actions/phone-sign-in-on";
import { phoneCountries } from "@core/phone/live";

const BARE_3600 = 3600;
export async function AccountPage({ searchParams }: { searchParams: Promise<{ welcome?: string }> }) {
  const { welcome } = await searchParams;
  const [phoneOn, sb, notesOn] = await Promise.all([phoneSignInOn(), supabaseServer(), aiNotesOn()]);
  const me = (await getMe())!;
  const { data: acc } = await sb.from("accounts").select("first_name,last_name,city,residence_state,roles,photo_path").eq("user_id", me.userId).single();
  const photoUrl = acc?.photo_path ? (await sb.storage.from("photos").createSignedUrl(acc.photo_path, BARE_3600)).data?.signedUrl ?? null : null;
  const { data: mine } = await sb.from("profiles").select("slug,name,kind").eq("owner_id", me.userId).order("name");
  const { data: blocks } = await sb.rpc("my_blocks");
  const { data: settings } = await sb.rpc("settings_get");
  const saved = (Array.isArray(settings) ? settings[0] : settings) as { look?: string; language?: string | null } | null;
  const [look, lang, t] = [saved?.look ? asLook(saved.look) : await getLook(), saved?.language ? asLang(saved.language) : await getLang(), await getT()];
  const blockList = (blocks ?? []) as { blocked: string; member_no: number; display_name: string }[];
  // null = the setting isn't in the database yet (migration 20261217080000 not applied): shown as "opens soon".
  const { data: tr, error: trErr } = await sb.from("accounts").select("ai_training_opt_out").eq("user_id", me.userId).single();
  const optedOut = trErr ? null : Boolean((tr as { ai_training_opt_out?: boolean } | null)?.ai_training_opt_out);
  const share = `/members/${me.handle}`;
  const isWelcome = welcome === "1" || !me.setupDone;

  return (
    <div className="grid gap-6">
      <h1>{isWelcome ? `Welcome, ${me.firstName}` : "Your profile"}</h1>
      {isWelcome && <p className="notice">Set up your profile so other members know who you are. You can change it any time.</p>}
      <AccountForm welcome={isWelcome} acc={{ userId: me.userId, first_name: acc?.first_name ?? me.firstName, last_name: acc?.last_name ?? me.lastName,
        city: acc?.city ?? null, residence_state: acc?.residence_state ?? null, roles: acc?.roles ?? [], photoUrl }} />
      <EntityShell entityType="person" entityUuid={me.userId} title={me.firstName} role="Owner" claimed />

      <section id="look" className="panel grid scroll-mt-4 gap-3 p-4" aria-labelledby="look-h">
        <h2 id="look-h">{t("prefs.title")}</h2>
        <LookLangForm look={look} lang={lang} />
      </section>

      {phoneOn && (
        <section id="cell" className="panel grid scroll-mt-4 gap-3 p-4" aria-labelledby="cell-h">
          <h2 id="cell-h">Cell number</h2>
          <CellNumber countries={await phoneCountries()} current={me.phone ? (me.phone.startsWith("+") ? me.phone : `+${me.phone}`) : null} />
        </section>
      )}

      <section className="panel p-4 grid gap-2" aria-labelledby="pw-h">
        <h2 id="pw-h">Password</h2>
        <p>Change your password right here. You stay signed in, and no email is needed.</p>
        <p><Link href="/settings/security" className="inline-flex min-h-12 items-center font-semibold">My sign-in email and devices</Link></p>
        <p><Link href="/reset-password" className="inline-flex min-h-11 items-center font-semibold">Change my password</Link></p>
        <p><Link href="/account/card" className="inline-flex min-h-11 items-center font-semibold">My member card (ID with QR code)</Link></p>
      </section>

      <section className="panel p-4 grid gap-2" aria-labelledby="ids">
        <h2 id="ids">Your member number and share link</h2>
        <p>Member number: <span className="num font-semibold">#{me.memberNo}</span>. It never changes.</p>
        <p>Your profile link (members only): <Link href={share} className="num">{share}</Link></p>
        <CopyButton path={share} label="Copy my profile link" />
        <p className="text-sm text-muted">To bring someone new in, make a personal invite link on the <Link href="/invite">Invite page</Link>.</p>
      </section>

      <section className="panel p-4 grid gap-2" aria-labelledby="units-h">
        <h2 id="units-h">Measurements</h2>
        <p className="text-sm text-muted">Weights, distances, speeds and heights everywhere in HorseGPT.</p>
        <UnitsSwitch current={await getUnits()} compact />
      </section>

      <section className="grid gap-2" aria-labelledby="pages">
        <h2 id="pages">Your pages</h2>
        {(mine ?? []).length === 0 ? (
          <p className="text-muted">You haven’t made any pages. <Link href="/profiles/new">Make a page</Link> for your farm, business, riding, training or event.</p>
        ) : (
          <ul className="grid gap-1">{(mine ?? []).map((p) => <li key={p.slug}><Link href={`/profiles/${p.slug}`} className="inline-flex min-h-11 items-center">{p.name}</Link></li>)}</ul>
        )}
      </section>

      <section className="grid gap-2" aria-labelledby="privacy">
        <h2 id="privacy">Privacy</h2>
        <AiTrainingForm optedOut={optedOut} />
        {notesOn && <p><Link href="/ai/activity#memory" className="inline-flex min-h-11 items-center font-semibold">{t("memory.title")}</Link></p>}
      </section>

      <section className="grid gap-2" aria-labelledby="blocked">
        <h2 id="blocked">Members you blocked</h2>
        {blockList.length === 0 ? (
          <p className="text-muted">You haven&rsquo;t blocked anyone. To block someone, open their member page and tap Block.</p>
        ) : (
          <ul className="grid gap-2">
            {blockList.map((b) => (
              <li key={b.blocked} className="panel p-3 flex flex-wrap items-center justify-between gap-2">
                <span><span className="font-semibold">{b.display_name}</span></span>
                <BlockButton userId={b.blocked} back="/account" blocked />
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
