import "server-only";
import { NextResponse } from "next/server";
import { supabaseService } from "@core/supabase/service";
import { readTextOutcomes } from "../domain/text-outcome";
import { twilioSigned } from "../domain/twilio-signature";

/** Twilio reports here how each text ended. An error answer makes Twilio's report show as failed on its side. */
export async function textStatusPost(req: Request) {
  const token = process.env.TWILIO_AUTH_TOKEN;
  const site = (process.env.NEXT_PUBLIC_SITE_URL ?? "").replace(/\/+$/, "");
  const svc = supabaseService();
  if (!token || !site || !svc) return NextResponse.json({ error: "Server settings are missing" }, { status: 503 });

  const { pathname, search } = new URL(req.url);
  const body = await req.text();
  const json = (req.headers.get("content-type") ?? "").includes("json");
  if (!twilioSigned({ url: `${site}${pathname}${search}`, body, json, signature: req.headers.get("x-twilio-signature"), token })) {
    return NextResponse.json({ error: "Not allowed" }, { status: 403 });
  }
  const saves = await Promise.all(readTextOutcomes(body, json)
    .map((t) => svc.rpc("svc_text_outcome", { p_ref: t.ref, p_outcome: t.outcome, p_error: t.error })));
  if (saves.some((s) => s.error)) return NextResponse.json({ error: "Could not save" }, { status: 502 });
  return NextResponse.json({ saved: saves.length });
}
