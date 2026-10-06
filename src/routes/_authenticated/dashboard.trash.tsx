import { createFileRoute } from "@tanstack/react-router";
import { EventsListPage } from "./dashboard.events";

export const Route = createFileRoute("/_authenticated/dashboard/trash")({ component: TrashPage });

function TrashPage() {
  return <EventsListPage filter="trash" />;
}
