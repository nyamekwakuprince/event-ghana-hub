import { createFileRoute } from "@tanstack/react-router";
import { EventsListPage } from "./dashboard.events";

export const Route = createFileRoute("/_authenticated/dashboard/events/drafts")({
  component: () => <EventsListPage filter="drafts" />,
});
