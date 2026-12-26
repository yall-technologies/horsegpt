import "server-only";
import type { Metadata } from "next";
import { siteUrl } from "@core/email/send";
import { looksLike, tagToken } from "../domain/tag-view";
import { openCard } from "./open-card";

/** What a phone shows when the card's link is pasted into a message. A closed card says nothing about the horse. */
export async function cardPreview(typed: string): Promise<Metadata> {
  const token = tagToken(typed);
  const found = token ? await openCard(token) : null;
  if (!found || found === "down") return { title: "Horse card", robots: { index: false } };
  const title = found.view.barn_name || found.view.name;
  const description = looksLike(found.view);
  const image = `${await siteUrl()}/api/og?${new URLSearchParams({ title, horse: description, sub: "Horse card" })}`;
  return { title, description, robots: { index: false }, openGraph: { title, description, images: [image] }, twitter: { card: "summary_large_image", title, description, images: [image] } };
}
