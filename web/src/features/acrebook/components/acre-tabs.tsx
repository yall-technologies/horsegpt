import { Tabs } from "@core/ui/tabs";

const ITEMS = [{ href: "/acres", label: "Land", key: "land" }, { href: "/acres/measure", label: "Measure", key: "measure" }];
export const AcreTabs = ({ current }: { current: "land" | "measure" }) => <Tabs label="AcreBook" items={ITEMS} current={current} />;
