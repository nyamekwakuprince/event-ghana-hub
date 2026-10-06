import { createFileRoute } from "@tanstack/react-router";
import { TicketsPage } from "./dashboard.tickets";

export const Route = createFileRoute("/_authenticated/dashboard/attendees/checked-in")({
  component: CheckedInAttendeesPage,
});

function CheckedInAttendeesPage() {
  return <TicketsPage initialFilter="checked-in" />;
}
