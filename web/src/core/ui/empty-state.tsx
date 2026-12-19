import type { ReactNode } from "react";
import { ButtonLink } from "@core/ui/button";
import { Icon, type IconName } from "@core/ui/icons";
import { cx } from "@core/ui/cx";

// Nothing here yet: says what this place is for and the one thing to do next.
export function EmptyState({ title, body, icon, action, children, className }: {
  title: string; body?: ReactNode; icon?: IconName; action?: { label: string; href: string }; children?: ReactNode; className?: string;
}) {
  return (
    <div className={cx("grid justify-items-center gap-3 rounded-[16px] border border-line bg-card px-6 py-10 text-center", className)}>
      {icon && (
        <span className="grid h-12 w-12 place-items-center rounded-[12px] border border-line bg-side text-teal">
          <Icon name={icon} size={24} />
        </span>
      )}
      <h2 className="text-[19px]">{title}</h2>
      {body && <div className="max-w-prose text-muted">{body}</div>}
      {action && <ButtonLink href={action.href} variant="primary">{action.label}</ButtonLink>}
      {children}
    </div>
  );
}
