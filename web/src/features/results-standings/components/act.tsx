import type { ReactNode } from "react";
import type { ButtonVariant } from "@core/ui/button";
import { ActionForm } from "@/components/community/action-form";
import { statbookAction } from "../actions/statbook-action";

// One StatBook form: `act` names the write (domain/action-map.ts), `back` the page to refresh, `values` the hidden fields.
export function Act({ act, back, values, submit, variant = "secondary", children }: {
  act: string; back: string; values?: Record<string, string>; submit: ReactNode; variant?: ButtonVariant; children?: ReactNode;
}) {
  return <ActionForm action={statbookAction} submit={submit} variant={variant} hidden={{ do: act, back, ...values }}>{children}</ActionForm>;
}
