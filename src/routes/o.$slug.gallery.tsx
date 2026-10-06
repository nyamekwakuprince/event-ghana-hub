import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { usePublicOrg } from "@/lib/org";
import { ShareButton } from "./o.$slug";

export const Route = createFileRoute("/o/$slug/gallery")({ component: PublicGalleryPage });

function PublicGalleryPage() {
  const { slug } = Route.useParams();
  const organization = usePublicOrg(slug);
  const photos = useQuery({
    queryKey: ["public-gallery", organization.data?.id],
    enabled: !!organization.data?.id,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("gallery_photos")
        .select("id, image_url, caption, event_id, created_at")
        .eq("organization_id", organization.data!.id)
        .is("deleted_at", null)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
  });
  const events = useQuery({
    queryKey: ["public-gallery-events", organization.data?.id],
    enabled: !!organization.data?.id,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("events")
        .select("id, title")
        .eq("organization_id", organization.data!.id)
        .eq("status", "published")
        .is("deleted_at", null);
      if (error) throw error;
      return data ?? [];
    },
  });
  if (photos.isError || events.isError) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-10 sm:px-8">
        <div className="surface-card p-8 text-center">
          <h1 className="font-display text-3xl font-semibold text-primary">Gallery</h1>
          <p className="mt-3 text-sm text-muted-foreground">Gallery is currently unavailable.</p>
        </div>
      </div>
    );
  }
  if (!organization.data) return null;
  const grouped = new Map<string, { title: string; photos: typeof photos.data }>();
  const eventNames = new Map((events.data ?? []).map((event) => [event.id, event.title]));
  for (const photo of photos.data ?? []) {
    const key = photo.event_id || "general";
    const group = grouped.get(key) ?? {
      title: key === "general" ? "Gallery" : eventNames.get(key) || "Event moments",
      photos: [],
    };
    group.photos = [...(group.photos ?? []), photo];
    grouped.set(key, group);
  }
  return (
    <div className="mx-auto w-full max-w-6xl px-5 py-10 sm:py-14">
      <div className="flex items-center justify-between">
        <h1 className="font-display text-3xl font-semibold text-foreground">Gallery</h1>
        <ShareButton />
      </div>
      {[...grouped.values()].map((group) => (
        <section key={group.title} className="mt-8">
          <h2 className="font-display text-xl font-semibold text-foreground">{group.title}</h2>
          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {group.photos?.map((photo) => (
              <figure
                key={photo.id}
                className="overflow-hidden rounded-xl border border-border bg-card"
              >
                <img
                  src={photo.image_url}
                  alt={photo.caption || "Gallery photo"}
                  className="aspect-square w-full object-cover transition duration-300 hover:scale-105"
                />
                {photo.caption && (
                  <figcaption className="p-3 text-xs text-muted-foreground">
                    {photo.caption}
                  </figcaption>
                )}
              </figure>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
