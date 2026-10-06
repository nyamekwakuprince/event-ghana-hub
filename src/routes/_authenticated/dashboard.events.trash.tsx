import { createFileRoute } from "@tanstack/react-router";
import { EventsListPage } from "./dashboard.events";

export const Route = createFileRoute("/_authenticated/dashboard/events/trash")({
  component: () => <EventsListPage filter="trash" />,
});
