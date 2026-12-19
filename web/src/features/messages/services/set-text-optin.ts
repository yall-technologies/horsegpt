import "server-only";
import { call } from "./call";

// A follower's yes or stop to texts from one page (horsegpt.text_optin_set; logged).
export const setTextOptin = (page: string, on: boolean) => call<null>("text_optin_set", { p_page: page, p_on: on });
