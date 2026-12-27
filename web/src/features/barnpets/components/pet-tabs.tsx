import { Tabs } from "@core/ui/tabs";

const ITEMS = [{ href: "/pets", label: "Pets", key: "pets" }, { href: "/pets/sitting", label: "Pet sitting", key: "sitting" }, { href: "/pets/lost", label: "Lost pets", key: "lost" }];
export const PetTabs = ({ current }: { current: "pets" | "sitting" | "lost" }) => <Tabs label="BarnPets" items={ITEMS} current={current} />;
