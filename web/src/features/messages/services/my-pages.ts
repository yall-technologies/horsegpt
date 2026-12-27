import "server-only";
import type { MyPage } from "../domain/types";
import { rows } from "./rows";

export const myPages = async () => (await rows<MyPage>("msg_my_pages")).rows;
