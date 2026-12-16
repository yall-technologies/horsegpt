"use client";
import type { ComponentProps } from "react";

// A filter dropdown that applies itself as soon as you pick (the form still works with the Search button without scripts).
export function AutoSelect(props: ComponentProps<"select">) {
  return <select {...props} onChange={(e) => e.currentTarget.form?.requestSubmit()} />;
}
