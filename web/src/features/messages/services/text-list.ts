import "server-only";
import { pageRows } from "./page-call";

// The page owner's list for "Text from my phone" (horsegpt.text_list: owner only, every read logged).
export type TextRecipient = { name: string | null; phone: string };

export const textList = (page: string) => pageRows<TextRecipient>("text_list", page);
