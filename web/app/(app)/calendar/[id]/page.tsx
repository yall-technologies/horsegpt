import type { ComponentProps } from "react";
import { ItemPage, itemMetadata } from "@features/today-reminders/server";
import { addCheckAction } from "../../breeding/actions";

export const metadata = itemMetadata;

type Props = Omit<ComponentProps<typeof ItemPage>, "saveMareCheck">;
export default function CalendarItemPage(props: Props) {
  return <ItemPage {...props} saveMareCheck={addCheckAction} />;
}
