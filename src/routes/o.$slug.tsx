import { createFileRoute, Link, Outlet } from "@tanstack/react-router";
import { Search, Share2, Ticket } from "lucide-react";
import { useEffect } from "react";
import { useQuery } from "@tanstack/react-query";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { brandStyle, publicLogoUrl, usePublicOrg } from "@/lib/org";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/o/$slug")({
  head: () => ({ meta: [{ title: "EventHub organizer" }] }),
  component: PublicOrganizationLayout,
});

function PublicOrganizationLayout() {
  const { slug } = Route.useParams();
  const organization = usePublicOrg(slug);
  const org = organization.data;
  const logoUrl = publicLogoUrl(org?.logo_url);
  usePublicMetadata(org?.name ?? "EventHub", logoUrl);

  if (organization.isLoading) return <div className="flex min-h-screen items-center justify-center text-sm text-muted-foreground">Loading organization...</div>;
  if (organization.isError || !org) return <div className="flex min-h-screen items-center justify-center px-4 text-center text-sm text-muted-foreground">This organization is not available.</div>;

  return (
    <div className="org-themed min-h-screen bg-background" style={brandStyle(org.brand_palette)}>
      <header className="org-header border-b border-border/60 bg-card/80 px-4 py-5 sm:px-8">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-4 gap-y-2">
          <Link to="/o/$slug" params={{ slug }} className="mr-auto flex items-center gap-2 font-display text-xl font-semibold text-foreground">
            {logoUrl && <img src={logoUrl} alt="" className="size-8 rounded-md object-cover" />}
            {org.name}
          </Link>
          <nav className="order-3 flex w-full flex-wrap items-center gap-1 sm:gap-2 lg:order-none lg:w-auto">
            <Link to="/o/$slug" params={{ slug }} activeOptions={{ exact: true }} activeProps={{ className: "org-public-active" }} className="rounded-md px-3 py-2 text-sm font-medium text-foreground hover:bg-secondary">Home</Link>
            <Link to="/o/$slug/events" params={{ slug }} activeProps={{ className: "org-public-active" }} className="rounded-md px-3 py-2 text-sm font-medium text-foreground hover:bg-secondary">Events</Link>
            <Link to="/o/$slug/gallery" params={{ slug }} activeProps={{ className: "org-public-active" }} className="hidden rounded-md px-3 py-2 text-sm font-medium text-foreground hover:bg-secondary sm:block">Gallery</Link>
            <form action={`/o/${encodeURIComponent(slug)}/search`} method="get" role="search" aria-label="Search organizer events" className="org-nav-search ml-1 flex min-w-0 flex-1 items-center gap-1 sm:flex-none">
              <Input name="q" type="search" required placeholder="Search events" aria-label="Search events by title" className="org-nav-search-input h-9 min-w-0 sm:w-40" />
              <Button type="submit" variant="outline" size="icon" aria-label="Search events" title="Search events"><Search /></Button>
            </form>
          </nav>
          <div className="flex gap-2"><ShareButton label="Copy link" /><WhatsAppButton /></div>
        </div>
      </header>
      <main><Outlet /></main>
      <footer className="mt-16 bg-foreground text-background">
        <div className="mx-auto max-w-6xl px-5 py-12">
          <div className="flex flex-col gap-6 border-b border-background/15 pb-8 lg:flex-row lg:items-end lg:justify-between">
            <div><p className="font-display text-3xl font-bold leading-tight">Stay in the loop.</p><p className="mt-2 max-w-md text-sm opacity-70">Get updates about new events, community moments, and announcements.</p></div>
            <form className="flex w-full max-w-md overflow-hidden rounded-full bg-background p-1" onSubmit={(event) => event.preventDefault()}><Input type="email" required placeholder="Your email address" aria-label="Your email address" className="min-w-0 flex-1 border-0 bg-transparent text-foreground shadow-none" /><Button type="submit" size="icon" aria-label="Submit email" className="size-10 shrink-0 rounded-full">↗</Button></form>
          </div>
          <div className="grid gap-8 py-8 sm:grid-cols-2 lg:grid-cols-4">
            <div><span className="font-display text-xl font-bold">{org.name}</span><p className="mt-3 text-sm leading-relaxed opacity-65">{org.bio}</p></div>
            <div><h2 className="text-sm font-semibold uppercase tracking-wider opacity-80">Useful links</h2><div className="mt-4 space-y-2 text-sm opacity-65"><Link className="block hover:opacity-100" to="/o/$slug/events" params={{ slug }}>All events</Link><Link className="block hover:opacity-100" to="/o/$slug/gallery" params={{ slug }}>Gallery</Link></div></div>
          </div>
          <div className="border-t border-background/15 pt-5 text-xs opacity-50">© {new Date().getFullYear()} {org.name}. All rights reserved.</div>
        </div>
      </footer>
    </div>
  );
}

export function PublicPage({ eyebrow, title, text, icon: Icon }: { eyebrow: string; title: string; text: string; icon: typeof Ticket }) {
  return (
    <div className="mx-auto max-w-5xl px-4 py-12 sm:px-8 sm:py-20">
      <section className="org-public-hero rounded-xl border border-border/60 p-8 sm:p-14">
        <Icon className="size-8 text-accent" />
        <p className="mt-8 text-xs font-semibold uppercase tracking-[0.18em] text-primary">{eyebrow}</p>
        <h1 className="mt-3 max-w-2xl font-display text-4xl font-semibold text-primary sm:text-6xl">{title}</h1>
        <p className="mt-5 max-w-xl text-base text-foreground/75">{text}</p>
        <Button className="mt-8">Explore events</Button>
      </section>
    </div>
  );
}

export function usePublicEvents(orgId: string | undefined) {
  return useQuery({
    queryKey: ["public-events", orgId],
    enabled: !!orgId,
    queryFn: async () => {
      const { data, error } = await supabase.from("events").select("id, title, slug, description, image_url, image_crop_url, venue, starts_at, ends_at, status, deleted_at").eq("organization_id", orgId!).eq("status", "published").is("deleted_at", null).order("starts_at");
      if (error) throw error;
      const publicEvents = data ?? [];
      if (publicEvents.length === 0) return [];
      const eventIds = publicEvents.map((event) => event.id);
      const [tierResult, photoResult] = await Promise.all([
        supabase.from("ticket_tiers").select("id, event_id, name, price").in("event_id", eventIds).order("created_at"),
        supabase.from("gallery_photos").select("event_id").eq("organization_id", orgId!).in("event_id", eventIds),
      ]);
      if (tierResult.error) throw tierResult.error;
      if (photoResult.error) throw photoResult.error;

      const tiersByEvent = new Map<string, { id: string; name: string; price: number }[]>();
      for (const tier of tierResult.data ?? []) {
        const tiers = tiersByEvent.get(tier.event_id) ?? [];
        tiers.push({ id: tier.id, name: tier.name, price: Number(tier.price) });
        tiersByEvent.set(tier.event_id, tiers);
      }
      const photoCounts = new Map<string, number>();
      for (const photo of photoResult.data ?? []) {
        if (photo.event_id) photoCounts.set(photo.event_id, (photoCounts.get(photo.event_id) ?? 0) + 1);
      }

      return publicEvents.map((event) => ({
        ...event,
        ticketTiers: tiersByEvent.get(event.id) ?? [],
        photoCount: photoCounts.get(event.id) ?? 0,
      }));
    },
  });
}

export function ShareButton({ label = "Share" }: { label?: string }) {
  async function share() {
    const url = window.location.href;
    await navigator.clipboard.writeText(url);
  }
  return <Button type="button" variant="outline" size="sm" onClick={share}><Share2 />{label}</Button>;
}

export function WhatsAppButton() {
  return <Button type="button" variant="outline" size="sm" onClick={() => window.open(`https://wa.me/?text=${encodeURIComponent(`${document.title} ${window.location.href}`)}`, "_blank", "noopener,noreferrer")}><Share2 />WhatsApp</Button>;
}

export function usePublicMetadata(title: string, image: string | null) {
  useEffect(() => {
    document.title = title;
    setMeta("og:title", title);
    setMeta("og:image", image);
  }, [title, image]);
}

function setMeta(property: string, content: string | null) {
  if (!content) return;
  let tag = document.querySelector(`meta[property="${property}"]`);
  if (!tag) { tag = document.createElement("meta"); tag.setAttribute("property", property); document.head.appendChild(tag); }
  tag.setAttribute("content", content);
}

