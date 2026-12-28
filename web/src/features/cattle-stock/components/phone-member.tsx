"use client";
import { createContext, useContext, type ReactNode } from "react";

const Who = createContext<string | null>(null);
/** The signed-in member, for what waits on this phone. */
export const usePhoneMember = () => useContext(Who);
export function PhoneMember({ who, children }: { who: string | null; children: ReactNode }) {
  return <Who value={who}>{children}</Who>;
}
