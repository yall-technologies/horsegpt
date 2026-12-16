import Link from "next/link";

const LINKS = [
  { href: "/admin/invites", label: "All invites" },
  { href: "/admin/reports", label: "Reports" },
  { href: "/admin/support-replies", label: "Support replies" },
  { href: "/admin/business", label: "Business enquiries" },
];

export function AdminNav({ current }: { current: string }) {
  return (
    <nav aria-label="Admin" className="flex flex-wrap gap-2">
      {LINKS.map((l) => (
        <Link key={l.href} href={l.href} aria-current={l.href === current ? "page" : undefined}
          className={`btn ${l.href === current ? "btn-primary" : "btn-secondary"} text-sm`}>{l.label}</Link>
      ))}
    </nav>
  );
}
