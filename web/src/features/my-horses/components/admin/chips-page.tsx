import type { Metadata } from "next";
import { supabaseServer } from "@core/supabase/server";
import { EmptyState, ErrorState } from "@core/ui";
import { MyHorsesAdminShell } from "./admin-shell";

const MINUTE_CHARS = 16; // "YYYY-MM-DDTHH:MM"

export const chipsAdminMetadata: Metadata = { title: "Chip lookups (admin)" };
type Row = { id: string; member: string | null; found: boolean; horse: string | null; told: boolean; at: string; in_hour: number; hour_limit: number };

// /admin/my-horses/chips: who looked up a chip, newest first. The chip number itself is never kept, so it can't show.
export async function ChipsAdminPage() {
  const sb = await supabaseServer();
  const { data, error } = await sb.rpc("admin_chip_lookups");
  const rows = (data ?? []) as Row[];
  return (
    <MyHorsesAdminShell here="/admin/my-horses/chips" title="Chip lookups" sub="Who looked up a chip, whether a horse came up, and whether the owner was told. Numbers are never kept." note={{}}>
      {error ? <ErrorState title="Chip lookups didn't load" body="Reload the page to try again." />
        : rows.length === 0 ? <EmptyState icon="search" title="No chip lookups yet" body="Each lookup members make shows here." />
        : (
          <div className="overflow-x-auto rounded-[12px] border border-line bg-card">
            <table className="w-full text-left text-[15px]">
              <caption className="sr-only">Chip lookups, newest first</caption>
              <thead><tr><th scope="col" className="p-3">When</th><th scope="col" className="p-3">Member</th><th scope="col" className="p-3">Found</th><th scope="col" className="p-3">Owner told</th><th scope="col" className="p-3">In that hour</th></tr></thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id} className="border-t border-line">
                    <td className="p-3 tabular-nums"><time dateTime={r.at}>{r.at.slice(0, MINUTE_CHARS).replace("T", " ")}</time></td>
                    <td className="p-3">{r.member ?? "A member"}</td>
                    <td className="p-3">{r.found ? (r.horse ?? "A horse") : "No horse"}</td>
                    <td className="p-3">{r.told ? "Yes" : "No"}</td>
                    <td className={`p-3 tabular-nums ${r.in_hour >= r.hour_limit ? "font-semibold text-danger" : ""}`}>{r.in_hour} of {r.hour_limit}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
    </MyHorsesAdminShell>
  );
}
