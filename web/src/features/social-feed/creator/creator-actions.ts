"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getMe } from "@core/supabase/server";
import { createGiftCheckout, giftPaymentsReady } from "@features/plans-billing/server";
import { isUuid } from "../domain/social-core";
import { money, parseDollars } from "../domain/community";
import { siteOrigin } from "../domain/site-origin";
import { socialLimits } from "../config/limits";
import { CAP_LINE, CAP_LONG, CAP_MONEY, CAP_NAME, CAP_REF, CAP_WORD } from "../config/caps";
import { addLink, giftTarget, hype, joinTier, leaveTier, saveLabel, saveSettings, saveTier, setTierActive } from "./creator-data";

export type CreatorState = { error?: string; done?: string };
const text = (f: FormData, k: string, max: number) => String(f.get(k) ?? "").trim().slice(0, max);
const id = (f: FormData, k: string) => (isUuid(String(f.get(k) ?? "")) ? String(f.get(k)) : null);
const after = (r: { ok: boolean; error?: string }, done: string, path: string): CreatorState => {
  if (!r.ok) return { error: r.error };
  revalidatePath(path, "layout");
  return { done };
};

// One action for the Fan Club and earnings screen and the post extras; "do" names the step.
export async function creatorAction(_: CreatorState, f: FormData): Promise<CreatorState> {
  const me = await getMe();
  if (!me) return { error: "Sign in again." };
  const post = id(f, "post"), tier = id(f, "tier");
  switch (String(f.get("do") ?? "")) {
    case "tier": {
      const name = text(f, "name", CAP_WORD);
      if (!name) return { error: "Give the level a name." };
      return after(await saveTier({ name, perks: text(f, "perks", CAP_LONG) || null, price_ref: text(f, "price_ref", CAP_REF) || null }), "Level saved.", "/studio/earnings");
    }
    case "tier_on": return tier ? after(await setTierActive(tier, f.get("on") === "1"), "Saved.", "/studio/earnings") : { error: "Reload and try again." };
    case "settings": return after(await saveSettings({ gifts_on: f.get("gifts_on") === "on", fan_club_on: f.get("fan_club_on") === "on" }), "Saved.", "/studio/earnings");
    case "join": return tier ? after(await joinTier(tier), "You're in the Fan Club.", "/members") : { error: "Reload and try again." };
    case "leave": return tier ? after(await leaveTier(tier, me.userId), "You left the Fan Club.", "/members") : { error: "Reload and try again." };
    case "hype": return post ? after(await hype(post), "Hyped. It gets a boost in For you this week.", "/feed") : { error: "Reload and try again." };
    case "label": {
      const sponsor = text(f, "sponsor", CAP_NAME);
      return post && sponsor ? after(await saveLabel(post, sponsor), "Label added.", "/feed") : { error: "Name the sponsor." };
    }
    case "link": {
      const ref = text(f, "listing_ref", CAP_REF), label = text(f, "label", CAP_WORD);
      return post && ref && label ? after(await addLink(post, ref, label), "Link added.", "/feed") : { error: "Add the listing and a short label." };
    }
    default: return { error: "Reload and try again." };
  }
}

// A gift or tip on a post: Stripe checkout through Plans and Billing; the gift is written after Stripe says paid.
export async function giftAction(_: CreatorState, f: FormData): Promise<CreatorState> {
  const me = await getMe();
  if (!me) return { error: "Sign in again." };
  if (!giftPaymentsReady()) return { error: "Payments aren't switched on yet. Nothing was charged." };
  const post = id(f, "post");
  const target = post ? await giftTarget(post) : null;
  if (!post || !target) return { error: "This post isn't here any more." };
  const pick = text(f, "amount", CAP_MONEY);
  const cents = parseDollars(pick === "other" ? text(f, "other", CAP_MONEY) : pick);
  const L = await socialLimits();
  const lo = L.social_donation_min_cents, hi = L.social_donation_max_cents;
  if (!cents || cents < lo || cents > hi) return { error: `Pick an amount between ${money(lo)} and ${money(hi)}.` };
  const base = await siteOrigin();
  const session = await createGiftCheckout({
    amountCents: cents, name: "Gift on HorseGPT",
    successUrl: `${base}/gift/done?session_id={CHECKOUT_SESSION_ID}`, cancelUrl: `${base}/feed/${post}`,
    metadata: { kind: "creator_gift", post, creator: target.author, giver: me.userId, note: text(f, "note", CAP_LINE) },
  });
  if (!session?.url) return { error: "Checkout didn't open. Nothing was charged. Try again in a minute." };
  redirect(session.url);
}
