"use client";
import { useState } from "react";
import { Icon } from "@/components/ui/icons";

// A video's still picture, or a plain video icon when there is none (Vimeo) or it doesn't load.
export function Thumb({ src }: { src: string | null }) {
  const [bad, setBad] = useState(false);
  if (!src || bad) return <span className="grid h-full place-items-center text-muted"><Icon name="video" size={40} /></span>;
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt="" loading="lazy" onError={() => setBad(true)} className="h-full w-full object-cover" />;
}
