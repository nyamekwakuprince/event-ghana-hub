import { createFileRoute, Link } from "@tanstack/react-router";
import type { CSSProperties, MouseEvent } from "react";
import { CalendarDays, Clock3 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { usePublicEvents } from "./o.$slug";
import { PublicEventCard } from "@/components/public-event-card";
import { usePublicOrg } from "@/lib/org";
import { supabase } from "@/integrations/supabase/client";
import { useQuery } from "@tanstack/react-query";
import { isEventPast } from "@/lib/event-schedule";

export const Route = createFileRoute("/o/$slug/")({ component: PublicHomePage });

function PublicHomePage() {
  const { slug } = Route.useParams();
  const organization = usePublicOrg(slug);
  const events = usePublicEvents(organization.data?.id);
  const photos = useQuery({
    queryKey: ["public-photo-hero", organization.data?.id],
    enabled: !!organization.data?.id,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("gallery_photos")
        .select("id, image_url")
        .eq("organization_id", organization.data!.id)
        .is("deleted_at", null)
        .order("created_at", { ascending: false })
        .limit(18);
      if (error) throw error;
      return data ?? [];
    },
  });
  if (!organization.data) return null;
  const org = organization.data;
  const publicEvents = events.data ?? [];
  const upcomingEvents = publicEvents.filter((event) => !isEventPast(event.sale_cutoff_at));
  const pastEvents = publicEvents.filter((event) => isEventPast(event.sale_cutoff_at)).reverse();
  const heroStyle = {
    "--hero-accent": org.brand_palette.accent,
  } as CSSProperties;

  return (
    <div className="org-home w-full">
      <section
        style={heroStyle}
        className="mx-auto flex min-h-screen max-w-6xl flex-col items-center justify-between gap-10 bg-background px-5 py-20 text-foreground lg:flex-row lg:py-32"
      >
        <div className="max-w-xl text-left">
          <h1 className="font-display text-5xl leading-tight text-foreground sm:text-6xl lg:text-7xl">
            {org.name} <span className="text-[var(--hero-accent)]">#1</span> Events &amp;
            Experiences
          </h1>
          <p className="mt-6 text-lg text-muted-foreground">
            {org.bio ||
              "Discover memorable events, connect with your community, and create experiences people will talk about."}
          </p>
          <div className="mt-8 flex flex-wrap gap-4">
            <Button
              asChild
              size="lg"
              className="rounded-xl bg-[var(--hero-accent)] px-8 py-3.5 font-medium text-foreground shadow-lg transition hover:brightness-110 active:scale-95"
            >
              <a
                href="#upcoming-events"
                onClick={(event) => scrollToSection(event, "upcoming-events")}
              >
                Explore events
              </a>
            </Button>
            <Button
              asChild
              size="lg"
              variant="outline"
              className="rounded-xl border-border bg-background px-8 py-3.5 font-medium text-foreground shadow-sm transition hover:bg-muted active:scale-95"
            >
              <a href="#past-events" onClick={(event) => scrollToSection(event, "past-events")}>
                View gallery
              </a>
            </Button>
          </div>
        </div>
        <div className="w-full lg:w-1/2">
          <HeroGallery images={photos.data ?? []} />
        </div>
      </section>

      <div className="mx-auto w-full max-w-6xl px-5 py-12 sm:px-8 sm:py-16">
        <section id="upcoming-events" className="scroll-mt-8">
          <div className="mb-5 flex items-center gap-2">
            <CalendarDays className="text-accent" />
            <h2 className="font-display text-2xl font-semibold text-foreground">Upcoming events</h2>
          </div>
          {upcomingEvents.length ? (
            <div className="org-event-grid">
              {upcomingEvents.map((event) => (
                <PublicEventCard
                  key={event.id}
                  event={event}
                  href={{
                    to: "/o/$slug/events/$eventSlug",
                    params: { slug, eventSlug: event.slug },
                  }}
                  photoCount={event.photoCount}
                  fallbackImage={org.logo_url}
                />
              ))}
            </div>
          ) : (
            <p className="py-8 text-sm text-muted-foreground">No upcoming events yet.</p>
          )}
        </section>
        <section id="past-events" className="mt-14 scroll-mt-8">
          <div className="mb-5 flex items-center gap-2">
            <Clock3 className="text-accent" />
            <h2 className="font-display text-2xl font-semibold text-foreground">Past events</h2>
          </div>
          {pastEvents.length ? (
            <div className="org-event-grid">
              {pastEvents.map((event) => (
                <PublicEventCard
                  key={event.id}
                  event={event}
                  href={{
                    to: "/o/$slug/events/$eventSlug",
                    params: { slug, eventSlug: event.slug },
                  }}
                  photoCount={event.photoCount}
                  fallbackImage={org.logo_url}
                />
              ))}
            </div>
          ) : (
            <p className="py-8 text-sm text-muted-foreground">No past events yet.</p>
          )}
        </section>
      </div>
    </div>
  );
}

function scrollToSection(event: MouseEvent<HTMLAnchorElement>, sectionId: string) {
  event.preventDefault();
  document.getElementById(sectionId)?.scrollIntoView({
    behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
    block: "start",
  });
  window.history.replaceState(null, "", `#${sectionId}`);
}

function HeroGallery({ images }: { images: { id: string; image_url: string }[] }) {
  if (images.length < 6)
    return (
      <div className="flex aspect-square w-full items-center justify-center rounded-3xl border border-border bg-muted p-8">
        <span className="text-center text-sm text-muted-foreground">
          Add photos to show the event gallery
        </span>
      </div>
    );
  const filledImages = Array.from({ length: 9 }, (_, index) => images[index % images.length]!);
  const columns = [filledImages.slice(0, 3), filledImages.slice(3, 6), filledImages.slice(6, 9)];
  return (
    <div className="grid aspect-square grid-cols-3 gap-3 overflow-hidden rounded-3xl">
      {columns.map((column, columnIndex) => (
        <div key={columnIndex} className="overflow-hidden">
          <div className={`hero-gallery-track hero-gallery-track-${columnIndex}`}>
            {[...column, ...column].map((image, imageIndex) => (
              <img
                key={`${image.id}-${imageIndex}`}
                src={image.image_url}
                alt=""
                loading={imageIndex < 3 ? "eager" : "lazy"}
                decoding="async"
                className="mb-3 aspect-square w-full rounded-2xl object-cover shadow-md last:mb-0"
              />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
