import type { ReactNode } from "react";
import { ButtonLink } from "@core/ui/button";
import { Icon, type IconName } from "@core/ui/icons";
import { cx } from "@core/ui/cx";

// Nothing here yet: a quiet line and the one thing to do next, straight on the canvas (never a box).
export function EmptyState({ title, body, icon, action, children, className }: {
  title: string; body?: ReactNode; icon?: IconName; action?: { label: string; href: string }; children?: ReactNode; className?: string;
}) {
  return (
    <div className={cx("grid justify-items-center gap-2 px-6 py-12 text-center", className)}>
      {icon && <Icon name={icon} size={36} className="mb-1 text-muted" />}
      <h2 className="text-[20px]">{title}</h2>
      {body && <div className="max-w-[36ch] text-[15px] text-muted">{body}</div>}
      {action && <ButtonLink href={action.href} variant="primary" className="mt-3">{action.label}</ButtonLink>}
      {children}
    </div>
  );
}
