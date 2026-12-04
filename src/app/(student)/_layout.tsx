import { RoleTabs, type TabSpec } from "@/components/navigation/role-tabs";

const TABS: TabSpec[] = [
  { name: "home", title: "Home", icon: "home", iconOutline: "home-outline" },
  { name: "events", title: "Events", icon: "calendar-month", iconOutline: "calendar-month-outline" },
  { name: "my-events", title: "My events", icon: "ticket-confirmation", iconOutline: "ticket-confirmation-outline" },
  { name: "alerts", title: "Alerts", icon: "bell", iconOutline: "bell-outline" },
  { name: "profile", title: "Profile", icon: "account", iconOutline: "account-outline" },
];

export default function StudentLayout() {
  return <RoleTabs tabs={TABS} />;
}
