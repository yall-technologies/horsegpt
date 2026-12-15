import { redirect } from "next/navigation";
import { getMe } from "@/lib/supabase/server";
import { Logo } from "@/components/logo";
import { NavLinks } from "@/components/nav-links";
import { signOut } from "@/app/sign-in/actions";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const me = await getMe();
  if (!me) redirect("/sign-in");
  const links = [
    { href: "/chat", label: "Chat" },
    { href: "/horses", label: "Horses" },
    { href: "/profiles", label: "Pages" },
    { href: "/invite", label: "Invite" },
    { href: "/account", label: "You" },
    ...(me.isAdmin ? [{ href: "/admin/invites", label: "Admin" }, { href: "/admin/reports", label: "Reports" }] : []),
  ];
  return (
    <div className="min-h-dvh flex flex-col">
      <header className="border-b border-line bg-paper">
        <div className="mx-auto max-w-5xl px-3 flex items-center justify-between gap-2">
          <Logo href="/chat" size={36} />
          <form action={signOut}>
            <button className="btn btn-secondary text-sm">Sign out</button>
          </form>
        </div>
        <nav aria-label="Main" className="mx-auto max-w-5xl px-1 overflow-x-auto">
          <NavLinks links={links} />
        </nav>
      </header>
      <main id="main" className="flex-1 mx-auto w-full max-w-5xl px-3 py-5">{children}</main>
    </div>
  );
}
