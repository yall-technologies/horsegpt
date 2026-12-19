import type { Metadata } from "next";
import Link from "next/link";
import { Card } from "@core/ui";
import { MyHorsesAdminShell } from "./admin-shell";

export const myHorsesAdminMetadata: Metadata = { title: "My Horses (admin)" };

const ELSEWHERE: [string, string, string][] = [
  ["/admin/settings", "Switches and settings", "Every My Horses switch and limit, with its range and who changed it."],
  ["/admin/visibility", "Visibility", "Who sees each horse detail to start with. Owners narrow their own horses."],
  ["/admin/claims", "Claims", "Ownership and registry claims waiting, oldest first."],
  ["/admin/same-names", "Duplicates and merges", "Horses that look like the same horse, side by side."],
];

// /admin/my-horses: what an admin can run for My Horses, and where the shared screens are.
export function MyHorsesAdminPage() {
  return (
    <MyHorsesAdminShell here="/admin/my-horses" title="My Horses" sub="Lists, fix requests, chip lookups and view-as. Every save goes in the audit log." note={{}}>
      <ul className="grid gap-3 sm:grid-cols-2">
        {ELSEWHERE.map(([href, label, body]) => (
          <li key={href}><Card className="grid gap-1"><Link href={href} className="font-semibold">{label}</Link><p className="text-[15px] text-muted">{body}</p></Card></li>
        ))}
      </ul>
    </MyHorsesAdminShell>
  );
}
