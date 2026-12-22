import { SHARE } from "../config/limits.ts";

export type SharePermission = "view" | "add_records" | "edit";
export type ShareRow = {
  holderKind: "person" | "llc" | "family" | "co_owner";
  holderLabel: string;
  shareBps: number;
  permission: SharePermission;
};

export function shareTotalBps(rows: ShareRow[]): number {
  return rows.reduce((sum, row) => sum + row.shareBps, 0);
}

export function sharesBalance(rows: ShareRow[]): boolean {
  return shareTotalBps(rows) === SHARE.fullBps;
}

export function ledgerCascade(permission: SharePermission): boolean {
  return permission === "add_records" || permission === "edit";
}
