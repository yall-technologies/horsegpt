"use client";
import { useEffect } from "react";
import { ensureDeviceKey } from "./sealed-key-store";

// Quietly gives this device a sealed-chat key the first time Messages opens, so others can start a sealed chat with
// this member. Shows nothing.
export function SealedKeySetup({ me }: { me: string }) {
  useEffect(() => { void ensureDeviceKey(me).catch(() => null); }, [me]);
  return null;
}
