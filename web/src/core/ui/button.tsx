import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { cx } from "@core/ui/cx";
import { Icon, type IconName } from "@core/ui/icons";

const BARE_20 = 20;
const BARE_22 = 22;
export type ButtonVariant = "primary" | "secondary" | "ghost" | "danger" | "gold";
export type ButtonSize = "md" | "sm" | "icon";

const VARIANT: Record<ButtonVariant, string> = {
  primary: "bg-teal text-white border-teal hover:bg-teal-dark hover:border-teal-dark hover:text-white",
  secondary: "bg-soft text-ink border-transparent hover:bg-line hover:text-ink",
  ghost: "bg-transparent text-ink border-transparent hover:bg-soft hover:text-ink",
  danger: "bg-transparent text-error border-error hover:bg-error-soft hover:text-error",
  gold: "bg-gold text-ink border-gold hover:brightness-95 hover:text-ink",
};

// Pills. md: the main size, 48px on phones and 44px from tablet up. Nothing goes under 44px (gloves).
const SIZE: Record<ButtonSize, string> = {
  md: "min-h-12 md:min-h-11 px-5 text-[16px] md:text-[15px]",
  sm: "min-h-11 px-4 text-[15px]",
  icon: "h-12 w-12 md:h-11 md:w-11 p-0",
};

export function buttonClass(variant: ButtonVariant = "secondary", size: ButtonSize = "md", extra?: string) {
  return cx(
    "inline-flex items-center justify-center gap-2 rounded-full border font-semibold no-underline whitespace-nowrap",
    "transition-colors disabled:opacity-55 disabled:cursor-not-allowed aria-disabled:opacity-55 aria-disabled:cursor-not-allowed",
    VARIANT[variant], SIZE[size], extra,
  );
}

type Common = { variant?: ButtonVariant; size?: ButtonSize; icon?: IconName; children?: ReactNode };

export function Button({ variant = "secondary", size = "md", icon, className, children, type = "button", ...rest }:
  Common & ComponentProps<"button">) {
  return (
    <button type={type} className={buttonClass(variant, size, className)} {...rest}>
      {icon && <Icon name={icon} size={size === "icon" ? BARE_22 : BARE_20} />}
      {children}
    </button>
  );
}

export function ButtonLink({ variant = "secondary", size = "md", icon, className, children, ...rest }:
  Common & ComponentProps<typeof Link>) {
  return (
    <Link className={buttonClass(variant, size, className)} {...rest}>
      {icon && <Icon name={icon} size={20} />}
      {children}
    </Link>
  );
}
