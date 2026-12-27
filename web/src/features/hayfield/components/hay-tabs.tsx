import { Tabs } from "@core/ui/tabs";

const ITEMS = [{ href: "/hay", label: "Fields", key: "fields" }, { href: "/hay/stock", label: "Hay", key: "stock" }, { href: "/hay/water", label: "Water", key: "water" }, { href: "/hay/weather", label: "Spray and cut days", key: "weather" }];
export const HayTabs = ({ current }: { current: "fields" | "stock" | "water" | "weather" }) => <Tabs label="HayField" items={ITEMS} current={current} />;
