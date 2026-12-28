"use client";
import { createContext, useContext, useState, type ReactNode } from "react";

/** The moment picked on the replay slider (ms from the start), so a comment can point at it. */
const Moment = createContext<{ ms: number; setMs: (ms: number) => void }>({ ms: 0, setMs: () => {} });
export const useMoment = () => useContext(Moment);
export function MomentProvider({ children }: { children: ReactNode }) {
  const [ms, setMs] = useState(0);
  return <Moment.Provider value={{ ms, setMs }}>{children}</Moment.Provider>;
}
