import { createFileRoute } from "@tanstack/react-router";
import { EventCreatePage } from "./dashboard.events";

export const Route = createFileRoute("/_authenticated/dashboard/events/new")({
  component: EventCreatePage,
});
