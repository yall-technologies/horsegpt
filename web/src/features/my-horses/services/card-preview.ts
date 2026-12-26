import "server-only";
import type { Metadata } from "next";
import { siteUrl } from "@core/email/send";
import { looksLike, tagToken } from "../domain/tag-view";
import { lookAtCard } from "./look-at-card";

/** What a phone shows when the card's link is pasted into a message. A closed card says nothing about the horse. A preview is not a visit, so it isn't counted. */
export async function cardPreview(typed: string): Promise<Metadata> {
  const token = tagToken(typed);
  const found = token ? await lookAtCard(token, false) : null;
  if (!found || found === "down") return { title: "Horse card", robots: { index: false } };
  const title = found.barn_name || found.name;
  const description = looksLike(found);
  const image = `${await siteUrl()}/api/og?${new URLSearchParams({ title, horse: description, sub: "Horse card" })}`;
  return { title, description, robots: { index: false }, openGraph: { title, description, images: [image] }, twitter: { card: "summary_large_image", title, description, images: [image] } };
}
