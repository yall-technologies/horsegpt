import "server-only";
import { forgetCached } from "@core/data/user-cache";
import { storeCacheKey } from "../config/store-cache";

export const forgetStore = (userId: string) => forgetCached(storeCacheKey(userId));
