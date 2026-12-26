"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@core/ui/button";

const ROUND = 1; // about 7 miles: near enough for shows, and never an exact spot in an address bar

/** Asks this phone where it is, to sort shows by miles. */
export function NearMeButton() {
  const router = useRouter();
  const [said, setSaid] = useState<string | null>(null);
  const go = () => navigator.geolocation.getCurrentPosition((p) => router.push(`/feed?show=near&at=${p.coords.latitude.toFixed(ROUND)},${p.coords.longitude.toFixed(ROUND)}`), () => setSaid("Your phone wouldn't say where you are. Shows in your state are listed instead."));
  return <><Button size="sm" icon="pin" onClick={go}>Use where I am</Button>{said && <p role="status" className="basis-full text-[15px] text-muted">{said}</p>}</>;
}
