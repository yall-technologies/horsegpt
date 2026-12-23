"use client";
import Image from "next/image";
import Link from "next/link";
import { Avatar, initialsOf } from "@core/ui/avatar";
import { Icon } from "@core/ui/icons";
import { useShell } from "@core/ui/shell-context";
import { useT } from "@core/i18n/client";
import type { ShellMe } from "./account-menu";
import { PrimaryLinks } from "./primary-links";

// The closed laptop sidebar: a slim strip of icons, so the everyday places stay one click away.
export function SideRail({ me }: { me: ShellMe }) {
  const { setSidebarCollapsed, openAppsDock } = useShell();
  const t = useT();
  return (
    <div className="flex h-full flex-col items-center gap-3 py-3">
      <button type="button" onClick={() => setSidebarCollapsed(false)} aria-label={t("shell.openSidebar")} title={t("shell.openSidebar")}
        className="grid h-12 w-12 place-items-center rounded-full hover:bg-soft">
        <Image src="/logo-96.png" alt="" width={32} height={32} className="rounded-[9px]" priority />
      </button>
      <nav aria-label="Everyday places"><PrimaryLinks compact /></nav>
      <button type="button" onClick={openAppsDock} aria-haspopup="dialog" aria-label="Apps" title="Apps"
        className="grid h-12 w-12 place-items-center rounded-full hover:bg-soft">
        <Icon name="appsGrid" size={24} />
      </button>
      <Link href={`/members/${me.handle}`} aria-label="My profile" title="My profile"
        className="mt-auto grid h-12 w-12 place-items-center rounded-full no-underline hover:bg-soft">
        <Avatar initials={initialsOf(me.firstName, me.lastName)} size={36} />
      </Link>
    </div>
  );
}
