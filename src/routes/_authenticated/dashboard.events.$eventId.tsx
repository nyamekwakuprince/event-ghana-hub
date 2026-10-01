import { createFileRoute } from "@tanstack/react-router";
import { EventDetailPage } from "./dashboard.events";

export const Route = createFileRoute("/_authenticated/dashboard/events/$eventId")({ component: EventIdPage });

function EventIdPage() {
	const { eventId } = Route.useParams();
	return <EventDetailPage eventId={eventId} />;
}
