"use client";
import { Button } from "@core/ui";

export function PrintPaper() {
  return <Button type="button" variant="secondary" onClick={() => window.print()}>Print this paper</Button>;
}
