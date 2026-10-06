import { createFileRoute } from "@tanstack/react-router";
import { EventsSummaryPage } from "./dashboard.events";

export const Route = createFileRoute("/_authenticated/dashboard/events/")({
  component: EventsSummaryPage,
});
