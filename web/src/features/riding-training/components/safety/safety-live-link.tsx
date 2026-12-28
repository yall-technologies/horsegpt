"use client";
import { useState } from "react";
import type { MyLiveLink } from "../../data/live-link";
import { LiveLink } from "../track/live-link";

export function SafetyLiveLink({ link: first }: { link: MyLiveLink | null }) {
  const [link, setLink] = useState(first);
  return <LiveLink link={link} horse="" onChange={setLink} riding={false} />;
}
