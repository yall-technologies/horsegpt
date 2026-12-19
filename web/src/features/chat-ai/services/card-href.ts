import "server-only";
import { CARD_PREFIX } from "../domain/agent-engine-shared";

export const cardHref = (id: string) => `${CARD_PREFIX}${id}`;
