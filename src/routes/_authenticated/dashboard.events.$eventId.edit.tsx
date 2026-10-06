import { createFileRoute } from "@tanstack/react-router";
import { EventEditPage } from "./dashboard.events";

export const Route = createFileRoute("/_authenticated/dashboard/events/$eventId/edit")({
  component: EventIdEditPage,
});

function EventIdEditPage() {
  const { eventId } = Route.useParams();
  return <EventEditPage eventId={eventId} />;
}
