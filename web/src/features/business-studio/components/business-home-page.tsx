import Link from "next/link";
import { EntityShell, Icon, PageHeader, type IconName } from "@core/ui";
import { getMe, supabaseServer } from "@core/supabase/server";

const TOOLS: { href: string; icon: IconName; title: string; body: string }[] = [
  { href: "/business/studio", icon: "gauge", title: "Owner Studio", body: "Codes, promo kits and posts" },
  { href: "/crm", icon: "user", title: "Followers", body: "People who follow your page" },
  { href: "/sites", icon: "globe", title: "Ranch site", body: "Your own page on the web" },
];

export async function BusinessHomePage() {
  const me = await getMe();
  const sb = await supabaseServer();
  const { data } = await sb.from("profiles").select("id, name").eq("owner_id", me?.userId ?? "").limit(1);
  const page = ((data ?? []) as { id: string; name: string }[])[0];
  return (
    <div className="mx-auto grid w-full max-w-[640px] gap-5">
      <PageHeader title="Your business" />
      {page ? <EntityShell entityType="organization" entityUuid={page.id} title={page.name} subtitle="Your page" role="Producer" claimed /> : null}
      <ul className="divide-y divide-line overflow-hidden rounded-[var(--radius-card)] bg-card">
        {TOOLS.map((t) => (
          <li key={t.href}>
            <Link href={t.href} className="flex min-h-16 items-center gap-3 px-4 py-3 text-ink no-underline hover:bg-soft hover:text-ink">
              <Icon name={t.icon} className="text-teal" />
              <span className="min-w-0 flex-1"><span className="block font-semibold">{t.title}</span><span className="block text-[14px] text-muted">{t.body}</span></span>
              <Icon name="chevronRight" size={20} className="text-muted" />
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
