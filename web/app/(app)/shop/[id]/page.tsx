import type { Metadata } from "next";
import { StoreMembers } from "@features/feed-tack-store/server";
import { ShopPage } from "@features/marketplace/server";

export const metadata: Metadata = { title: "Shop" };

export default function Page({ params }: { params: Promise<{ id: string }> }) {
  return <><ShopPage params={params} /><StoreMembers params={params} /></>;
}
