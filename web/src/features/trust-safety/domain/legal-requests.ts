// Validation for the public legal request forms (privacy and data, copyright, record corrections).
// Pure functions so they can be unit tested. Nothing here talks to the database.

const BARE_20 = 20;
const BARE_30 = 30;
const BARE_40 = 40;
const BARE_60 = 60;
const BARE_120 = 120;
const BARE_300 = 300;
const BARE_2000 = 2000;
export const PRIVACY_TYPES = [
  ["access", "Show me the information you have about me"],
  ["fix", "Fix information that is wrong"],
  ["delete", "Delete my information"],
  ["hide", "Hide my name on results pages"],
  ["do_not_sell", "Do not sell or share my information"],
  ["child", "I'm a parent or guardian asking about my child"],
] as const;
export type PrivacyType = (typeof PRIVACY_TYPES)[number][0];

export const CORRECTION_TYPES = [
  ["wrong_result", "A result is wrong (placing, time, score or earnings)"],
  ["wrong_horse", "Wrong horse details or pedigree"],
  ["wrong_person", "Wrong person, or two people mixed up"],
  ["fake", "This horse or result isn't real"],
  ["other", "Something else"],
] as const;

export const RELATIONS = [
  ["self", "It's about me"],
  ["parent", "I'm the parent or guardian of the person"],
  ["agent", "I'm acting for the person, with their permission"],
  ["owner", "I own or co-own the horse"],
  ["other", "Other"],
] as const;

export type RequestKind = "privacy" | "copyright" | "correction" | "parent";
export type Checked = { ok: true; email: string; payload: Record<string, string | boolean> } | { ok: false; error: string; field: string };

const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const LINK = /^(https?:\/\/\S+|\/\S*)$/i;
const has = (list: readonly (readonly [string, string])[], v: string) => list.some(([k]) => k === v);
const clip = (v: unknown, n: number) => String(v ?? "").trim().slice(0, n);

function base(f: Record<string, unknown>): Checked | { email: string; name: string } {
  const name = clip(f.name, BARE_120);
  const email = clip(f.email, 200).toLowerCase();
  if (!name) return { ok: false, error: "Type your full name.", field: "name" };
  if (!EMAIL.test(email)) return { ok: false, error: "Type an email address we can reply to.", field: "email" };
  return { email, name };
}

export function checkRequest(kind: RequestKind, f: Record<string, unknown>): Checked {
  const b = base(f);
  if ("ok" in b) return b;
  const page = clip(f.page, 500);
  if (page && !LINK.test(page)) return { ok: false, error: "Paste the full link to the page, starting with https://", field: "page" };

  if (kind === "privacy") {
    const type = clip(f.type, BARE_30);
    const details = clip(f.details, BARE_2000);
    if (!has(PRIVACY_TYPES, type)) return { ok: false, error: "Pick what you'd like us to do.", field: "type" };
    if ((type === "fix" || type === "child") && !details) return { ok: false, error: "Tell us what to change, or which child and page this is about.", field: "details" };
    return { ok: true, email: b.email, payload: { name: b.name, type, page, details, relation: clip(f.relation, BARE_20) } };
  }

  if (kind === "parent") {
    const child = clip(f.child_first_name, BARE_60);
    const state = clip(f.state, 2).toUpperCase();
    if (!child) return { ok: false, error: "Type your child's first name.", field: "child_first_name" };
    if (f.under_13 !== "on") return { ok: false, error: "Confirm your child is under 13.", field: "under_13" };
    if (f.guardian !== "on") return { ok: false, error: "Confirm you are the child's parent or legal guardian.", field: "guardian" };
    if (f.consent !== "on") return { ok: false, error: "Tick the consent box to continue.", field: "consent" };
    return { ok: true, email: b.email, payload: { name: b.name, child_first_name: child, state, guardian: true, consent: true } };
  }

  if (kind === "correction") {
    const type = clip(f.type, BARE_30);
    const details = clip(f.details, BARE_2000);
    const proof = clip(f.proof, 500);
    const relation = clip(f.relation, BARE_20);
    if (!page) return { ok: false, error: "Paste the link to the record that's wrong.", field: "page" };
    if (!has(CORRECTION_TYPES, type)) return { ok: false, error: "Pick what's wrong.", field: "type" };
    if (!details) return { ok: false, error: "Tell us what's wrong and what it should say.", field: "details" };
    if (proof && !LINK.test(proof)) return { ok: false, error: "Proof must be a link (a results page, a photo link or a file link).", field: "proof" };
    if (relation && !has(RELATIONS, relation)) return { ok: false, error: "Pick how you're connected to this record.", field: "relation" };
    return { ok: true, email: b.email, payload: { name: b.name, type, page, details, proof, relation } };
  }

  // copyright (DMCA notice): every item the law asks for.
  const work = clip(f.work, BARE_2000);
  const address = clip(f.address, BARE_300);
  const phone = clip(f.phone, BARE_40);
  const signature = clip(f.signature, BARE_120);
  if (!work) return { ok: false, error: "Describe the work you say was copied.", field: "work" };
  if (!page) return { ok: false, error: "Paste the link to the copy on HorseGPT.", field: "page" };
  if (!address) return { ok: false, error: "Type your mailing address.", field: "address" };
  if (!phone) return { ok: false, error: "Type a phone number.", field: "phone" };
  if (f.good_faith !== "on") return { ok: false, error: "Tick the good-faith statement.", field: "good_faith" };
  if (f.accurate !== "on") return { ok: false, error: "Tick the accuracy statement.", field: "accurate" };
  if (!signature || signature.toLowerCase() !== b.name.toLowerCase()) return { ok: false, error: "Type your full name exactly as above to sign.", field: "signature" };
  return { ok: true, email: b.email, payload: { name: b.name, work, page, address, phone, good_faith: true, accurate: true, signature } };
}

// Sign-up age question. Under 13: no account is made and nothing is kept.
export const AGE_GROUPS = [
  ["under_13", "Under 13"],
  ["13_17", "13 to 17"],
  ["18_plus", "18 or older"],
] as const;
export type AgeGroup = (typeof AGE_GROUPS)[number][0];
export const isAgeGroup = (v: unknown): v is AgeGroup => AGE_GROUPS.some(([k]) => k === v);

// A prefilled email to support, used when the request store isn't reachable.
export function mailtoFallback(kind: RequestKind, payload: Record<string, string | boolean>, email: string) {
  const subject = { privacy: "Privacy request", copyright: "Copyright notice", correction: "Record correction", parent: "Parent account request" }[kind];
  const body = [`Reply to: ${email}`, ...Object.entries(payload).filter(([, v]) => v !== "").map(([k, v]) => `${k}: ${v}`)].join("\n");
  return `mailto:support@horsegpt.com?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}
