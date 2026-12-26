import "server-only";
import { ask } from "./call";

export type SocialNumbers = {
  posts: number; stories: number; reached: number; reactions: number; comments: number; saves: number; watched_seconds: number; new_followers: number;
  top: { id: string; body: string; people: number; reactions: number; comments: number; saves: number }[];
};
export const socialNumbers = (page: string | null, days: number) => ask<SocialNumbers>("social_numbers", { p_page: page, p_days: days });
export type TrendingTopic = { topic: string; posts: number; people: number };
export const trendingTopics = () => ask<TrendingTopic>("topics_trending");
