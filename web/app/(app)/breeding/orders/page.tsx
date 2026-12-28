import type { Metadata } from "next";
import { OrdersScreen } from "@features/breeding-stallions/server";

export const metadata: Metadata = { title: "Semen orders" };

export default function OrdersPage() {
  return <OrdersScreen />;
}
