"use client";
import { createContext, useContext, type ReactNode } from "react";
import { TOOLS_DEFAULTS, type ToolsRules } from "../config/tools-defaults";

// The live Admin numbers, read once by the layout and shared with every calculator on the page.
const Rules = createContext<ToolsRules>(TOOLS_DEFAULTS);
export const useToolsRules = () => useContext(Rules);
export function ToolsRulesProvider({ rules, children }: { rules: ToolsRules; children: ReactNode }) {
  return <Rules.Provider value={rules}>{children}</Rules.Provider>;
}
