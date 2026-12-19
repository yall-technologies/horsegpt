"use client";
import { Button } from "@core/ui";

export function PrintButton() {
  return <Button variant="primary" icon="file" onClick={() => window.print()}>Print</Button>;
}
