"use client";
import { useEffect } from "react";
import { useApps } from "./apps-context";

/** Counts one open of a made app, for "Opened lately". Draws nothing. */
export function MadeOpened({ app }: { app: string }) {
  const { opened } = useApps();
  useEffect(() => { opened(app); }, [app, opened]);
  return null;
}
