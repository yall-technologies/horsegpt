"use client";
import { useState } from "react";
import { Button } from "@core/ui/button";

export function Discard({ what, onDiscard }: { what: string; onDiscard: () => void }) {
  const [sure, setSure] = useState(false);
  return sure ? <Button variant="danger" onClick={onDiscard}>Yes, throw it away</Button> : <Button variant="ghost" onClick={() => setSure(true)}>Throw this {what} away</Button>;
}
