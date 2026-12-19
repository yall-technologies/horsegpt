"use client";
import Link from "next/link";
import { useCallback, useRef, useState } from "react";
import { signOut } from "@features/accounts-signin";
import { Avatar, initialsOf } from "@/components/ui/avatar";
import { Icon, type IconName } from "@/components/ui/icons";
import { useDismiss } from "./use-dismiss";
import { useShell } from "./shell-context";
import { useT } from "@/lib/i18n/client";
import { forgetOfflinePages } from "@/components/sw-register";

export type ShellMe = { firstName: string; lastName: string; handle: string; isAdmin: boolean; isPro?: boolean; unread?: number; planName?: string | null };

// Account and plan, bottom-left (like ChatGPT and Claude). Opens a small menu upward.
export function AccountMenu({ me, onNavigate }: { me: ShellMe; onNavigate?: () => void }) {
  const [open, setOpen] = useState(false);
  const t = useT();
  const box = useRef<HTMLDivElement>(null);
  const close = useCallback(() => setOpen(false), []);
  useDismiss(box, open, close);
  const go = () => { setOpen(false); onNavigate?.(); };
  const { openFeedback } = useShell();
  const item = (href: string, label: string, icon: IconName) => (
    <Link role="menuitem" href={href} onClick={go}
      className="flex min-h-11 items-center gap-3 rounded-[10px] px-3 text-[15px] text-ink no-underline hover:bg-soft hover:text-ink">
      <Icon name={icon} className="text-muted" />{label}
    </Link>
  );
  return (
    <div ref={box} className="relative mt-2 border-t border-line pt-2">
      {open && (
        <div role="menu" aria-label={t("account.menuLabel")}
          className="absolute bottom-full left-0 right-0 z-30 mb-2 rounded-[14px] border border-line bg-card p-1.5 shadow-[var(--shadow-pop)]">
          {item(`/members/${me.handle}`, "My public profile", "user")}
          {item("/account", t("account.profile"), "settings")}
          {item("/account#look", t("account.lookLang"), "settings")}
          {item("/plans", t("account.plans"), "ribbon")}
          {item("/parent", "My kids", "user")}
          {item("/producer", "Run events", "flag")}
          {me.isAdmin && item("/admin", t("account.admin"), "shield")}
          {item("/help/install", t("account.install"), "share")}
          {item("/support", t("account.help"), "help")}
          {item("/legal", t("account.legal"), "lock")}
          {openFeedback && (
            <button type="button" role="menuitem" aria-haspopup="dialog" onClick={() => { setOpen(false); openFeedback(); }}
              className="flex min-h-12 w-full items-center gap-3 rounded-[10px] px-3 text-left text-[15px] hover:bg-soft">
              <Icon name="chat" className="text-muted" />Send feedback
            </button>
          )}
          <form action={signOut} onSubmit={forgetOfflinePages}>
            <button role="menuitem" className="flex min-h-11 w-full items-center gap-3 rounded-[10px] px-3 text-left text-[15px] hover:bg-soft">
              <Icon name="signOut" className="text-muted" />{t("account.signOut")}
            </button>
          </form>
        </div>
      )}
      <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} aria-haspopup="menu"
        className="flex w-full items-center gap-3 rounded-[12px] p-2.5 text-left hover:bg-soft">
        <Avatar initials={initialsOf(me.firstName, me.lastName)} />
        <span className="min-w-0 flex-1 leading-[1.3]">
          <span className="block truncate text-[15px] font-bold">{me.firstName} {me.lastName}</span>
          <span className="block text-[13.5px] text-muted">{me.planName ? t("account.namedPlan", { name: me.planName }) : t("account.freePlan")}</span>
        </span>
        <Icon name="settings" className="text-muted" />
        <span className="sr-only">{t("account.menu")}</span>
      </button>
    </div>
  );
}
