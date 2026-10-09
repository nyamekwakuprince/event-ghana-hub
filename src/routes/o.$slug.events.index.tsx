import { createFileRoute } from "@tanstack/react-router";
import { CalendarDays } from "lucide-react";
import { PublicPage, usePublicEvents } from "./o.$slug";
import { PublicEventCard } from "@/components/public-event-card";
import { usePublicOrg } from "@/lib/org";
import { isEventPast } from "@/lib/event-schedule";

export const Route = createFileRoute("/o/$slug/events/")({ component: PublicEventsPage });

function PublicEventsPage() {
  const { slug } = Route.useParams();
  const organization = usePublicOrg(slug);
  const events = usePublicEvents(organization.data?.id);

  if (!organization.data)
    return (
      <PublicPage
        eyebrow="Events"
        title="Events"
        text="This organizer is not available."
        icon={CalendarDays}
      />
    );
  const org = organization.data;
  const publicEvents = events.data ?? [];
  const upcomingEvents = publicEvents.filter((event) => !isEventPast(event.sale_cutoff_at));
  const pastEvents = publicEvents.filter((event) => isEventPast(event.sale_cutoff_at)).reverse();
  const renderCards = (items: typeof publicEvents, isPast: boolean) => (
    <div className="org-event-grid">
      {items.map((event) => (
        <PublicEventCard
          key={event.id}
          event={event}
          href={{ to: "/o/$slug/events/$eventSlug", params: { slug, eventSlug: event.slug } }}
          isPast={isPast}
          fallbackImage={org.logo_url}
        />
      ))}
    </div>
  );

  return (
    <div className="mx-auto w-full max-w-6xl px-5 py-10 sm:px-8 sm:py-14">
      <h1 className="font-display text-3xl font-semibold text-foreground">Events</h1>
      {events.isLoading ? (
        <p className="mt-8 text-sm text-muted-foreground">Loading events...</p>
      ) : (
        <>
          <section className="mt-8" aria-labelledby="upcoming-events-heading">
            <div className="mb-5 flex items-center justify-between gap-3">
              <h2
                id="upcoming-events-heading"
                className="font-display text-2xl font-semibold text-foreground"
              >
                Upcoming events
              </h2>
              <span className="text-sm text-muted-foreground">{upcomingEvents.length}</span>
            </div>
            {upcomingEvents.length ? (
              renderCards(upcomingEvents, false)
            ) : (
              <p className="py-6 text-sm text-muted-foreground">No upcoming events yet.</p>
            )}
          </section>
          <section className="mt-14" aria-labelledby="past-events-heading">
            <div className="mb-5 flex items-center justify-between gap-3">
              <h2
                id="past-events-heading"
                className="font-display text-2xl font-semibold text-foreground"
              >
                Past events
              </h2>
              <span className="text-sm text-muted-foreground">{pastEvents.length}</span>
            </div>
            {pastEvents.length ? (
              renderCards(pastEvents, true)
            ) : (
              <p className="py-6 text-sm text-muted-foreground">No past events yet.</p>
            )}
          </section>
        </>
      )}
    </div>
  );
}
