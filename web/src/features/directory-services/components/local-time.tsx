"use client";
import { useState } from "react";
import { TextField } from "./fields";

const [MINUTES, WIDTH] = [60, 2];
const pad = (n: number) => String(n).padStart(WIDTH, "0");
/** "-07:00" for this phone on that day, summer time included. */
function offsetOn(local: string): string {
  const minutes = -new Date(local).getTimezoneOffset();
  if (Number.isNaN(minutes)) return "";
  const size = Math.abs(minutes);
  return `${minutes < 0 ? "-" : "+"}${pad(Math.floor(size / MINUTES))}:${pad(size % MINUTES)}`;
}
/** A day and time box that also sends how far this phone is from world time, so everybody gets the same moment. */
export function LocalTime({ name, label }: { name: string; label: string }) {
  const [at, setAt] = useState("");
  return <><TextField label={label} name={name} type="datetime-local" value={at} onChange={(e) => setAt(e.target.value)} required /><input type="hidden" name="offset" value={at ? offsetOn(at) : ""} /></>;
}
