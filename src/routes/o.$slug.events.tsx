import { createFileRoute, Outlet } from "@tanstack/react-router";

export const Route = createFileRoute("/o/$slug/events")({ component: PublicEventsLayout });

function PublicEventsLayout() {
  return <Outlet />;
}
