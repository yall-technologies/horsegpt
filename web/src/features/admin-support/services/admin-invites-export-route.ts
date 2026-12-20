import "server-only";
import { requireApiAdmin, textDenied } from "@core/supabase/api-guard";
import { supabaseServer } from "@core/supabase/server";

const BARE_10 = 10;
const COLS = ["email", "label", "channel", "inviter_name", "inviter_id", "status", "created_at", "sent_at", "opened_at", "used_at", "used_by", "revoked_at", "expires_at"] as const;

function cell(v: unknown) {
  let s = v == null ? "" : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`; // keep spreadsheet apps from running formulas
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export async function adminInvitesExport(req: Request) {
  const gate = await requireApiAdmin();
  if (gate.denied) return textDenied(gate.denied.status === 401 ? 401 : 403, gate.denied.status === 401 ? "Sign in first." : "Not allowed");
  const q = new URL(req.url).searchParams.get("q");
  const sb = await supabaseServer();
  const { data, error } = await sb.rpc("invite_list", { p_search: q || null });
  if (error) return new Response("Invites could not be read", { status: 500 });
  const rows = (data ?? []) as Record<string, unknown>[];
  const csv = [COLS.join(","), ...rows.map((r) => COLS.map((c) => cell(r[c])).join(","))].join("\r\n");
  const day = new Date().toISOString().slice(0, BARE_10);
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="horsegpt-invites-${day}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
