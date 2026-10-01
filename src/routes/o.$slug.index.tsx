import { createFileRoute } from "@tanstack/react-router";
import { Link } from "@tanstack/react-router";
import { CalendarDays } from "lucide-react";
import { PublicPage, ShareButton, usePublicEvents } from "./o.$slug";
import { PublicEventCard } from "@/components/public-event-card";
import { usePublicOrg } from "@/lib/org";
import { supabase } from "@/integrations/supabase/client";
import { useQuery } from "@tanstack/react-query";

export const Route = createFileRoute("/o/$slug/")({ component: PublicHomePage });

function PublicHomePage() {
  const { slug } = Route.useParams();
  const organization = usePublicOrg(slug);
  const events = usePublicEvents(organization.data?.id);
  const photos = useQuery({
    queryKey: ["public-photo-hero", organization.data?.id],
    enabled: !!organization.data?.id,
    queryFn: async () => {
      const { data, error } = await supabase.from("gallery_photos").select("id, image_url").eq("organization_id", organization.data!.id).is("deleted_at", null).order("created_at", { ascending: false }).limit(18);
      if (error) throw error;
      return data ?? [];
    },
  });
  if (!organization.data) return null;
  const org = organization.data;
  const upcomingEvents = events.data ?? [];
  return <div className="org-home mx-auto w-full max-w-6xl px-5 py-10 sm:py-14">
    <section className="grid items-center gap-8 rounded-3xl bg-secondary p-5 sm:p-8 lg:grid-cols-2 lg:gap-12 lg:p-12">
      <div><p className="text-xs font-bold uppercase tracking-[0.16em] text-accent">Welcome</p><h1 className="mt-3 max-w-xl font-display text-4xl font-semibold text-foreground sm:text-6xl">{org.name}</h1><p className="mt-4 max-w-xl text-base leading-relaxed text-muted-foreground">{org.bio || "Discover upcoming experiences from this organizer."}</p><div className="mt-6"><ShareButton label="Share organizer" /></div></div>
      <HeroGallery images={photos.data ?? []} />
    </section>
    <section className="org-home-events mt-12"><div className="mb-5 flex items-center gap-2"><CalendarDays className="text-accent" /><h2 className="font-display text-2xl font-semibold text-foreground">Upcoming events</h2></div>
      {upcomingEvents.length ? <div className="org-event-grid">{upcomingEvents.map((event) => <PublicEventCard key={event.id} event={event} href={{ to: "/o/$slug/events/$eventSlug", params: { slug, eventSlug: event.slug } }} photoCount={event.photoCount} fallbackImage={org.logo_url} />)}</div> : <p className="py-8 text-sm text-muted-foreground">No upcoming events yet.</p>}
    </section>
  </div>;
}

function HeroGallery({ images }: { images: { id: string; image_url: string }[] }) {
  if (images.length < 6) return <div className="flex aspect-square w-full items-center justify-center rounded-3xl border border-border bg-muted p-8 shadow-inner"><span className="text-center text-sm text-muted-foreground">Add photos to show the event gallery</span></div>;
  const filledImages = Array.from({ length: 9 }, (_, index) => images[index % images.length]!);
  const columns = [filledImages.slice(0, 3), filledImages.slice(3, 6), filledImages.slice(6, 9)];
  return <div className="grid aspect-square grid-cols-3 gap-3 overflow-hidden rounded-3xl">{columns.map((column, columnIndex) => <div key={columnIndex} className="overflow-hidden"><div className={`hero-gallery-track hero-gallery-track-${columnIndex}`}>{[...column, ...column].map((image, imageIndex) => <img key={`${image.id}-${imageIndex}`} src={image.image_url} alt="" loading={imageIndex < 3 ? "eager" : "lazy"} decoding="async" className="mb-3 aspect-square w-full rounded-2xl object-cover shadow-md last:mb-0" />)}</div></div>)}</div>;
}