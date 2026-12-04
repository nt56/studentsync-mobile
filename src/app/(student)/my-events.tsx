import { ComingSoon } from "@/components/ui/coming-soon";

export default function MyEvents() {
  return (
    <ComingSoon
      icon="ticket-confirmation"
      title="My events"
      phase={3}
      description="Your registrations and QR tickets."
    />
  );
}
