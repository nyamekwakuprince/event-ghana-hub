import { createFileRoute } from "@tanstack/react-router";
import { CalendarDays, Search } from "lucide-react";

import { PublicEventCard, type PublicEventCardData } from "@/components/public-event-card";
import { PublicPage, usePublicEvents } from "./o.$slug";
import { usePublicOrg } from "@/lib/org";
import { isEventPast } from "@/lib/event-schedule";

export const Route = createFileRoute("/o/$slug/search")({
  validateSearch: (search: Record<string, unknown>) => ({
    q: typeof search["q"] === "string" ? search["q"] : "",
  }),
  component: PublicEventSearchPage,
});

function PublicEventSearchPage() {
  const { slug } = Route.useParams();
  const { q: rawQuery } = Route.useSearch();
  const organization = usePublicOrg(slug);
  const events = usePublicEvents(organization.data?.id);
  const query = rawQuery.trim();
  const normalizedQuery = query.toLocaleLowerCase();

  if (!organization.data) {
    return (
      <PublicPage
        eyebrow="Search"
        title="Events"
        text="This organizer is not available."
        icon={CalendarDays}
      />
    );
  }

  const matchingEvents = normalizedQuery
    ? (events.data ?? []).filter((event) =>
        event.title.toLocaleLowerCase().includes(normalizedQuery),
      )
    : [];
  const upcoming = matchingEvents.filter((event) => !isEventPast(event.sale_cutoff_at));
  const past = matchingEvents.filter((event) => isEventPast(event.sale_cutoff_at)).reverse();
  return (
    <div className="mx-auto w-full max-w-6xl px-5 py-10 sm:py-14">
      <header className="org-search-heading">
        <Search className="size-5 text-accent" />
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">
          Event search
        </p>
        <h1 className="font-display text-3xl font-semibold text-primary">
          {query ? <>Results for “{query}”</> : "Search events"}
        </h1>
      </header>

      {events.isLoading ? (
        <p className="mt-8 text-sm text-muted-foreground">Searching events...</p>
      ) : events.isError ? (
        <p className="mt-8 text-sm text-muted-foreground">Event search is currently unavailable.</p>
      ) : !query ? (
        <p className="mt-8 text-sm text-muted-foreground">
          Enter a title to search this organizer’s events.
        </p>
      ) : (
        <>
          <SearchResultsSection
            title="Upcoming"
            events={upcoming}
            isPast={false}
            slug={slug}
            fallbackImage={organization.data.logo_url}
          />
          <SearchResultsSection
            title="Past"
            events={past}
            isPast={true}
            slug={slug}
            fallbackImage={organization.data.logo_url}
          />
        </>
      )}
    </div>
  );
}

type SearchEvent = PublicEventCardData;

function SearchResultsSection({
  title,
  events,
  isPast,
  slug,
  fallbackImage,
}: {
  title: string;
  events: SearchEvent[];
  isPast: boolean;
  slug: string;
  fallbackImage: string | null;
}) {
  return (
    <section className="org-search-results-section">
      <h2 className="font-display text-xl font-semibold text-primary">{title}</h2>
      {events.length === 0 ? (
        <p className="mt-3 text-sm text-muted-foreground">
          No matching {title.toLowerCase()} events.
        </p>
      ) : (
        <div className="org-event-grid mt-3">
          {events.map((event) => (
            <PublicEventCard
              key={event.id}
              event={event}
              href={{ to: "/o/$slug/events/$eventSlug", params: { slug, eventSlug: event.slug } }}
              isPast={isPast}
              fallbackImage={fallbackImage}
            />
          ))}
        </div>
      )}
    </section>
  );
}
