"use client";
import { createContext, useContext } from "react";

export type ShellUser = {
  firstName: string;
  lastName: string;
  handle: string;
  unread: number;
};

export type ShellState = {
  openDrawer: () => void;
  openAppsDock: () => void;
  sidebarCollapsed: boolean;
  setSidebarCollapsed: (v: boolean) => void;
  // Opens the "Send feedback" sheet; null when this build has no feedback button.
  openFeedback: (() => void) | null;
  user: ShellUser | null;
  // App switches that are off for this person (feature_flags keys such as app_news).
  offApps: readonly string[];
};

export const ShellContext = createContext<ShellState>({
  openDrawer: () => {},
  openAppsDock: () => {},
  sidebarCollapsed: false,
  setSidebarCollapsed: () => {},
  openFeedback: null,
  user: null,
  offApps: [],
});

export const useShell = () => useContext(ShellContext);
