"use client";
import { Button } from "@core/ui/button";

export function PrintButton() {
  return <Button variant="primary" icon="doc" onClick={() => window.print()}>Print or save as PDF</Button>;
}
