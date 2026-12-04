import { RoleTabs, type TabSpec } from "@/components/navigation/role-tabs";

const TABS: TabSpec[] = [
  { name: "dashboard", title: "Dashboard", icon: "view-dashboard", iconOutline: "view-dashboard-outline" },
  { name: "moderation", title: "Moderation", icon: "shield-check", iconOutline: "shield-check-outline" },
  { name: "manage", title: "Manage", icon: "cog", iconOutline: "cog-outline" },
  { name: "alerts", title: "Alerts", icon: "bell", iconOutline: "bell-outline" },
  { name: "profile", title: "Profile", icon: "account", iconOutline: "account-outline" },
];

export default function AdminLayout() {
  return <RoleTabs tabs={TABS} />;
}
