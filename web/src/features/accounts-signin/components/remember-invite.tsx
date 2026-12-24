"use client";
import { useEffect } from "react";
import { rememberInvite } from "../actions/remember-invite";

/** On the join page: keeps the opened invite on this device. Shows nothing. */
export function RememberInvite({ code }: { code: string }) {
  useEffect(() => { rememberInvite(code).catch(() => {}); }, [code]);
  return null;
}
