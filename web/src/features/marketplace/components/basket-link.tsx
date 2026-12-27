"use client";
import { ButtonLink } from "@core/ui";
import { basketCount } from "../domain/basket-rules";
import { useBasket } from "./basket-store";

export function BasketLink({ member, shop }: { member: string; shop: string }) {
  const { lines } = useBasket(member, shop);
  const n = basketCount(lines);
  return <ButtonLink href={`/shop/basket?shop=${shop}`} variant={n ? "primary" : "secondary"}><span>Basket</span>{n > 0 && <span className="num">({n})</span>}</ButtonLink>;
}
