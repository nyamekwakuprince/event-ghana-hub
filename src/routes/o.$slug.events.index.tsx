import { createFileRoute } from "@tanstack/react-router";
import { CalendarDays } from "lucide-react";
import { PublicPage, usePublicEvents } from "./o.$slug";
import { PublicEventCard } from "@/components/public-event-card";
import { usePublicOrg } from "@/lib/org";

export const Route = createFileRoute("/o/$slug/events/")({ component: PublicEventsPage });

function PublicEventsPage() {
  const { slug } = Route.useParams();
  const organization = usePublicOrg(slug);
  const events = usePublicEvents(organization.data?.id);

  if (!organization.data) return <PublicPage eyebrow="Events" title="Events" text="This organizer is not available." icon={CalendarDays} />;
  const org = organization.data;
  return <div className="mx-auto w-full max-w-6xl px-5 py-10 sm:py-14"><h1 className="font-display text-3xl font-semibold text-foreground">Upcoming experiences</h1><div className="org-event-grid mt-6">{events.data?.map((event) => <PublicEventCard key={event.id} event={event} href={{ to: "/o/$slug/events/$eventSlug", params: { slug, eventSlug: event.slug } }} photoCount={event.photoCount} fallbackImage={org.logo_url} />)}</div></div>;
}