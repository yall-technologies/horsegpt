"use client";
import { createContext, useContext, type ReactNode } from "react";

const ReasonMin = createContext<number | null>(null);

export function ReasonMinProvider({ value, children }: { value: number; children: ReactNode }) {
  return <ReasonMin.Provider value={value}>{children}</ReasonMin.Provider>;
}

export function useReasonMin(): number {
  const value = useContext(ReasonMin);
  if (value == null) throw new Error("audit reason minimum is missing");
  return value;
}
