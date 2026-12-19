import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getMe } from "@core/supabase/server";
import { CLAIM_FIELDS, REASON_MAX, claimRule } from "@/lib/community-core";
import { fileClaim } from "@/lib/data/community";
import { ISO_DATE_CHARS, NAME_TEXT, NOTE_TEXT } from "../domain/text-limits";
import { CLAIM_PROOF_MAX_BYTES } from "../config/limits";

const MAX_FILES = 4;
const MAX_BYTES = CLAIM_PROOF_MAX_BYTES;

const Claim = z.object({
  target_kind: z.enum(["result", "horse", "parentage", "event"]),
  target_id: z.string().min(1).max(NAME_TEXT),
  target_label: z.string().min(1).max(NOTE_TEXT),
  field: z.enum(CLAIM_FIELDS.map((f) => f.key) as [string, ...string[]]),
  current_value: z.string().max(NOTE_TEXT),
  proposed_value: z.string().trim().min(1, "Say what it should be.").max(NOTE_TEXT),
  reason: z.string().trim().max(REASON_MAX),
  link: z.union([z.literal(""), z.url().max(500)]),
  posted_at: z.union([z.literal(""), z.string().regex(/^\d{4}-\d{2}-\d{2}/)]),
});

// POST multipart: one "This is wrong" claim with up to 4 proof files (photos or PDFs). Files go to the
// member's private folder; the claim goes to the review process. Nothing on the record changes here.
export async function claimsPost(req: Request) {
  const me = await getMe();
  if (!me) return NextResponse.json({ error: "Sign in to report a record." }, { status: 401 });
  const form = await req.formData().catch(() => null);
  if (!form) return NextResponse.json({ error: "That didn't arrive. Try again." }, { status: 400 });
  const raw = Object.fromEntries(["target_kind", "target_id", "target_label", "field", "current_value", "proposed_value", "reason", "link", "posted_at"]
    .map((k) => [k, String(form.get(k) ?? "")]));
  const p = Claim.safeParse(raw);
  if (!p.success) {
    const first = p.error.issues[0];
    const msg = first?.path[0] === "link" ? "That link doesn't look right. Paste the whole address, starting with https://"
      : first?.path[0] === "proposed_value" ? "Say what it should be." : "Something in the form is missing. Check it and send again.";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
  const files = form.getAll("file").filter((f): f is File => f instanceof File && f.size > 0);
  if (files.length > MAX_FILES) return NextResponse.json({ error: `Add up to ${MAX_FILES} files.` }, { status: 400 });
  const big = files.find((f) => f.size > MAX_BYTES);
  if (big) return NextResponse.json({ error: `${big.name} is over 10 MB. Send a smaller photo or the PDF.` }, { status: 413 });
  const wrongType = files.find((f) => !(f.type.startsWith("image/") || f.type === "application/pdf" || /\.(pdf|heic|heif|jpe?g|png|webp)$/i.test(f.name)));
  if (wrongType) return NextResponse.json({ error: `${wrongType.name} isn't a photo or PDF.` }, { status: 400 });

  const c = p.data;
  const rule = claimRule(c.field as never, c.posted_at || null, false);
  if (rule.evidenceRequired && !files.length && !c.link) return NextResponse.json({ error: "This record needs proof to be questioned. Add a photo, PDF or link." }, { status: 400 });

  const r = await fileClaim(me.userId, randomUUID(), {
    target_kind: c.target_kind, target_id: c.target_id, target_label: c.target_label, field: c.field as never,
    current_value: c.current_value || null, proposed_value: c.proposed_value, reason: c.reason, link: c.link || null, posted_at: c.posted_at ? c.posted_at.slice(0, ISO_DATE_CHARS) : null,
  }, files);
  if (!r.ok) return NextResponse.json({ error: r.error, missing: r.missing }, { status: r.missing ? 503 : 400 });
  return NextResponse.json(r.data);
}
