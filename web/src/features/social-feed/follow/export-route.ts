import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { followerExport } from "./contact-data";
import { toCsv } from "../domain/csv";
import { ISO_DAY } from "../config/caps";

const HEADER = ["Name", "Phone", "Email", "Texts OK", "Followed on"] as const;

// GET /profiles/[slug]/followers/export: the page owner's follower contact list as CSV.
// Owner check, the admin switch and the audit row all live in the database function follower_export.
export async function followerExportGet(_req: Request, { params }: { params: Promise<{ slug: string }> }): Promise<Response> {
  const { slug } = await params;
  const sb = await supabaseServer();
  const { data } = await sb.from("profiles").select("id,slug").eq("slug", slug).maybeSingle();
  const page = data as { id: string; slug: string } | null;
  if (!page) return new Response("Not found", { status: 404 });
  const r = await followerExport(page.id);
  if (r.state !== "ok") return new Response("Export isn't available for this page.", { status: 403 });
  const csv = toCsv(HEADER, r.rows.map((x) => [x.name, x.phone, x.email, x.text_ok ? "yes" : "no", x.followed_at.slice(0, ISO_DAY)]));
  return new Response(csv, {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="${page.slug.replace(/[^a-z0-9-]/gi, "")}-followers.csv"`,
      "cache-control": "no-store",
    },
  });
}
