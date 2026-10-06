import { createFileRoute, Outlet } from "@tanstack/react-router";

export const Route = createFileRoute("/_authenticated/dashboard/events/$eventId")({
  component: EventIdLayout,
});

function EventIdLayout() {
  return <Outlet />;
}
