"use client";
import { createContext, useContext } from "react";

export type ShellState = {
  openDrawer: () => void;
  sidebarCollapsed: boolean;
  setSidebarCollapsed: (v: boolean) => void;
  // Opens the "Send feedback" sheet; null when this build has no feedback button.
  openFeedback: (() => void) | null;
};

export const ShellContext = createContext<ShellState>({
  openDrawer: () => {}, sidebarCollapsed: false, setSidebarCollapsed: () => {}, openFeedback: null,
});

export const useShell = () => useContext(ShellContext);
