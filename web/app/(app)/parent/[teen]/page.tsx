import type { ComponentProps } from "react";
import type { Metadata } from "next";
import { MyTeenPage } from "@features/accounts-signin/server";
import { ChildChats } from "@features/messages/server";

export const metadata: Metadata = { title: "My teen" };
export default function Page(props: Omit<ComponentProps<typeof MyTeenPage>, "Chats">) {
  return <MyTeenPage {...props} Chats={ChildChats} />;
}
