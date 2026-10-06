import { createFileRoute } from "@tanstack/react-router";
import { TicketsPage } from "./dashboard.tickets";

export const Route = createFileRoute("/_authenticated/dashboard/attendees/paid")({
  component: PaidAttendeesPage,
});

function PaidAttendeesPage() {
  return <TicketsPage initialFilter="paid" />;
}
