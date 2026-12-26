"use client";
import type { ReactNode } from "react";
import { countTap } from "../actions/visitor-actions";
import { buttonClass } from "@core/ui/button";

/** A call, text, email or website link that also adds one to the business's own numbers. It never says who tapped. */
export function TapLink({ page, what, href, children }: { page: string; what: string; href: string; children: ReactNode }) {
  const away = href.startsWith("http");
  return <a href={href} onClick={() => void countTap(page, what)} className={buttonClass("secondary", "md", "flex-1")} {...(away ? { target: "_blank", rel: "noopener noreferrer nofollow ugc" } : {})}>{children}</a>;
}
