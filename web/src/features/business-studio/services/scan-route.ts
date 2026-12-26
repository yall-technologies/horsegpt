import "server-only";
import { NextResponse } from "next/server";
import { supabaseService } from "@core/supabase/service";

const CODE = /^[a-z0-9]{8}$/, OURS = /^\/(profiles|sites)\/[a-z0-9-]+(\?from=code)?$/;

/** A printed code was scanned: count it and open that page. Nothing about the visitor is kept. */
export async function scanRoute(request: Request, { params }: { params: Promise<{ code: string }> }): Promise<Response> {
  const code = (await params).code.toLowerCase(), sb = CODE.test(code) ? supabaseService() : null;
  const { data } = sb ? await sb.rpc("kit_scan", { p_code: code }) : { data: null };
  const to = typeof data === "string" && OURS.test(data) ? data : "/";
  return NextResponse.redirect(new URL(to, request.url), { headers: { "cache-control": "no-store" } });
}
