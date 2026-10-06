import { createFileRoute } from "@tanstack/react-router";
import { TicketsPage } from "./dashboard.tickets";

export const Route = createFileRoute("/_authenticated/dashboard/attendees/free")({
  component: FreeAttendeesPage,
});

function FreeAttendeesPage() {
  return <TicketsPage initialFilter="free" />;
}
