import { isValidElement, type ReactNode } from "react";

/** An article's plain words, for the AI: the same text the Help page shows, with each link's address after it. */
export function articleText(node: ReactNode): string {
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(articleText).join("");
  if (!isValidElement<{ children?: ReactNode; href?: unknown }>(node)) return "";
  const { children, href } = node.props;
  const text = articleText(children);
  if (typeof href === "string" && href.startsWith("/")) return `${text} (${href})`;
  return node.type === "p" ? `${text} ` : text;
}
