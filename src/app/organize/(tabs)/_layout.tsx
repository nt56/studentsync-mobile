import { RoleTabs, type TabSpec } from "@/components/navigation/role-tabs";

const TABS: TabSpec[] = [
  { name: "dashboard", title: "Dashboard", icon: "view-dashboard", iconOutline: "view-dashboard-outline" },
  { name: "events", title: "My events", icon: "calendar-edit", iconOutline: "calendar-edit" },
  { name: "browse", title: "Browse", icon: "compass", iconOutline: "compass-outline" },
  { name: "alerts", title: "Alerts", icon: "bell", iconOutline: "bell-outline" },
  { name: "profile", title: "Profile", icon: "account", iconOutline: "account-outline" },
];

export default function OrganizerLayout() {
  return <RoleTabs tabs={TABS} />;
}
