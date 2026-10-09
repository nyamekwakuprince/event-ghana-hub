import { createFileRoute, Link, Outlet } from "@tanstack/react-router";
import { Copy, Menu, MessageCircle, Search, Share2, Ticket, X } from "lucide-react";
import { useEffect, useState } from "react";
import { queryOptions, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { brandStyle, publicLogoUrl, publicOrgQueryOptions, usePublicOrg } from "@/lib/org";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/o/$slug")({
  loader: async ({ context, params }) => {
    const org = await context.queryClient
      .ensureQueryData(publicOrgQueryOptions(params.slug))
      .catch(() => null);
    const events = org
      ? await context.queryClient
          .ensureQueryData(publicEventsQueryOptions(org.id))
          .catch(() => null)
      : null;
    return { org, events, orgName: org?.name ?? null };
  },
  head: ({ loaderData }) => {
    const title = loaderData?.orgName ? `${loaderData.orgName} — Events` : "EventHub organizer";
    const description = loaderData?.orgName
      ? `Upcoming events and tickets from ${loaderData.orgName}.`
      : "Organizer events and tickets on EventHub.";
    return {
      meta: [
        { title },
        { name: "description", content: description },
        { property: "og:title", content: title },
        { property: "og:description", content: description },
        { property: "og:type", content: "website" },
        { name: "twitter:card", content: "summary" },
      ],
    };
  },
  component: PublicOrganizationLayout,
});

function PublicOrganizationLayout() {
  const { slug } = Route.useParams();
  const loaderData = Route.useLoaderData();
  const queryClient = useQueryClient();
  // Seed the browser cache with what the server already loaded, so no loading flash.
  if (loaderData.org && !queryClient.getQueryData(publicOrgQueryOptions(slug).queryKey)) {
    queryClient.setQueryData(publicOrgQueryOptions(slug).queryKey, loaderData.org);
    if (loaderData.events)
      queryClient.setQueryData(publicEventsQueryOptions(loaderData.org.id).queryKey, loaderData.events);
  }
  const organization = usePublicOrg(slug);
  const org = organization.data;
  const logoUrl = publicLogoUrl(org?.logo_url);
  const [logoFailed, setLogoFailed] = useState(false);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  usePublicMetadata(org?.name ?? "EventHub", logoUrl);
  useEffect(() => setLogoFailed(false), [logoUrl]);

  if (organization.isLoading)
    return (
      <div className="flex min-h-screen items-center justify-center text-sm text-muted-foreground">
        Loading organization...
      </div>
    );
  if (organization.isError || !org)
    return (
      <div className="flex min-h-screen items-center justify-center px-4 text-center text-sm text-muted-foreground">
        This organization is not available.
      </div>
    );

  return (
    <div className="org-themed min-h-screen bg-background" style={brandStyle(org.brand_palette)}>
      <header className="org-header border-b border-border/60 bg-card/95 px-4 py-3 sm:px-8">
        <div className="mx-auto grid w-full max-w-7xl grid-cols-[minmax(0,1fr)_auto_auto_auto] items-center gap-x-2 gap-y-3 lg:grid-cols-[auto_minmax(0,1fr)_minmax(15rem,20rem)_auto] lg:gap-x-6">
          <Link
            to="/o/$slug"
            params={{ slug }}
            className="col-start-1 row-start-1 flex min-w-0 items-center gap-2 font-display text-lg font-semibold text-foreground lg:col-start-1 lg:text-xl"
          >
            {logoUrl && !logoFailed ? (
              <img
                src={logoUrl}
                alt=""
                onError={() => setLogoFailed(true)}
                className="size-9 shrink-0 rounded-md object-cover"
              />
            ) : (
              <span
                aria-hidden="true"
                className="flex size-9 shrink-0 items-center justify-center rounded-md bg-accent text-sm font-bold text-foreground"
              >
                {org.name.trim().charAt(0).toUpperCase() || "U"}
              </span>
            )}
            <span className="sr-only lg:not-sr-only lg:truncate">{org.name}</span>
          </Link>
          <nav className="hidden min-w-0 items-center justify-center gap-1 overflow-x-auto sm:gap-2 lg:col-start-2 lg:row-start-1 lg:flex">
            <Link
              to="/o/$slug"
              params={{ slug }}
              activeOptions={{ exact: true }}
              activeProps={{ className: "org-public-active" }}
              className="whitespace-nowrap rounded-md px-3 py-2 text-sm font-medium text-foreground hover:bg-secondary"
            >
              Home
            </Link>
            <Link
              to="/o/$slug/events"
              params={{ slug }}
              activeProps={{ className: "org-public-active" }}
              className="whitespace-nowrap rounded-md px-3 py-2 text-sm font-medium text-foreground hover:bg-secondary"
            >
              Events
            </Link>
            <Link
              to="/o/$slug/gallery"
              params={{ slug }}
              activeProps={{ className: "org-public-active" }}
              className="whitespace-nowrap rounded-md px-3 py-2 text-sm font-medium text-foreground hover:bg-secondary"
            >
              Gallery
            </Link>
          </nav>
          <form
            action={`/o/${encodeURIComponent(slug)}/search`}
            method="get"
            role="search"
            aria-label="Search organizer events"
            className={`org-nav-search ${mobileSearchOpen ? "block" : "hidden"} col-span-4 row-start-2 min-w-0 lg:col-start-3 lg:col-span-1 lg:row-start-1 lg:block`}
          >
            <Input
              id="organizer-event-search"
              name="q"
              type="search"
              required
              placeholder="Search events"
              aria-label="Search events by title"
              autoFocus={mobileSearchOpen}
              className="org-nav-search-input h-10 w-full rounded-full"
              onKeyDown={(event) => {
                if (event.key === "Escape") setMobileSearchOpen(false);
              }}
            />
          </form>
          <div className="col-start-3 row-start-1 justify-self-end lg:col-start-4 lg:row-start-1">
            <ShareMenu />
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label={mobileSearchOpen ? "Close search" : "Open search"}
            aria-expanded={mobileSearchOpen}
            aria-controls="organizer-event-search"
            onClick={() => setMobileSearchOpen((open) => !open)}
            className="col-start-2 row-start-1 justify-self-end lg:hidden"
          >
            {mobileSearchOpen ? <X /> : <Search />}
          </Button>
          <div className="col-start-4 row-start-1 justify-self-end lg:hidden">
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label="Open navigation menu"
                  title="Menu"
                >
                  <Menu />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="min-w-44">
                <DropdownMenuItem asChild>
                  <Link to="/o/$slug" params={{ slug }}>
                    Home
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <Link to="/o/$slug/events" params={{ slug }}>
                    Events
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <Link to="/o/$slug/gallery" params={{ slug }}>
                    Gallery
                  </Link>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
      </header>
      <main>
        <Outlet />
      </main>
      <footer className="mt-16 bg-foreground text-background">
        <div className="mx-auto max-w-6xl px-5 py-12">
          <div className="flex flex-col gap-6 border-b border-background/15 pb-8 lg:flex-row lg:items-end lg:justify-between">
            <div>
              <p className="font-display text-3xl font-bold leading-tight">Stay in the loop.</p>
              <p className="mt-2 max-w-md text-sm opacity-70">
                Get updates about new events, community moments, and announcements.
              </p>
            </div>
            <form
              className="flex w-full max-w-md overflow-hidden rounded-full bg-background p-1"
              onSubmit={(event) => event.preventDefault()}
            >
              <Input
                type="email"
                required
                placeholder="Your email address"
                aria-label="Your email address"
                className="min-w-0 flex-1 border-0 bg-transparent text-foreground shadow-none"
              />
              <Button
                type="submit"
                size="icon"
                aria-label="Submit email"
                className="size-10 shrink-0 rounded-full"
              >
                ↗
              </Button>
            </form>
          </div>
          <div className="grid gap-8 py-8 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <span className="font-display text-xl font-bold">{org.name}</span>
              <p className="mt-3 text-sm leading-relaxed opacity-65">{org.bio}</p>
            </div>
            <div>
              <h2 className="text-sm font-semibold uppercase tracking-wider opacity-80">
                Useful links
              </h2>
              <div className="mt-4 space-y-2 text-sm opacity-65">
                <Link className="block hover:opacity-100" to="/o/$slug/events" params={{ slug }}>
                  All events
                </Link>
                <Link className="block hover:opacity-100" to="/o/$slug/gallery" params={{ slug }}>
                  Gallery
                </Link>
              </div>
            </div>
          </div>
          <div className="border-t border-background/15 pt-5 text-xs opacity-50">
            © {new Date().getFullYear()} {org.name}. All rights reserved.
          </div>
        </div>
      </footer>
    </div>
  );
}

export function PublicPage({
  eyebrow,
  title,
  text,
  icon: Icon,
}: {
  eyebrow: string;
  title: string;
  text: string;
  icon: typeof Ticket;
}) {
  return (
    <div className="mx-auto max-w-5xl px-4 py-12 sm:px-8 sm:py-20">
      <section className="org-public-hero rounded-xl border border-border/60 p-8 sm:p-14">
        <Icon className="size-8 text-accent" />
        <p className="mt-8 text-xs font-semibold uppercase tracking-[0.18em] text-primary">
          {eyebrow}
        </p>
        <h1 className="mt-3 max-w-2xl font-display text-4xl font-semibold text-primary sm:text-6xl">
          {title}
        </h1>
        <p className="mt-5 max-w-xl text-base text-foreground/75">{text}</p>
        <Button className="mt-8">Explore events</Button>
      </section>
    </div>
  );
}

export function usePublicEvents(orgId: string | undefined) {
  return useQuery({ ...publicEventsQueryOptions(orgId ?? ""), enabled: !!orgId });
}

export function publicEventsQueryOptions(orgId: string) {
  return queryOptions({
    queryKey: ["public-events", orgId],
    staleTime: 30_000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("events")
        .select(
          "id, title, slug, description, image_url, image_crop_url, venue, starts_at, ends_at, sale_cutoff_at, status, deleted_at",
        )
        .eq("organization_id", orgId)
        .eq("status", "published")
        .is("deleted_at", null)
        .order("starts_at");
      if (error) throw error;
      const publicEvents = data ?? [];
      if (publicEvents.length === 0) return [];
      const eventIds = publicEvents.map((event) => event.id);
      const [tierResult, photoResult] = await Promise.all([
        supabase
          .from("ticket_tiers")
          .select("id, event_id, name, price")
          .in("event_id", eventIds)
          .order("created_at"),
        supabase
          .from("gallery_photos")
          .select("event_id")
          .eq("organization_id", orgId)
          .in("event_id", eventIds),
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
        if (photo.event_id)
          photoCounts.set(photo.event_id, (photoCounts.get(photo.event_id) ?? 0) + 1);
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
  return (
    <Button type="button" variant="outline" size="sm" onClick={share}>
      <Share2 />
      {label}
    </Button>
  );
}

function ShareMenu() {
  async function copyCurrentLink() {
    try {
      await navigator.clipboard.writeText(window.location.href);
      toast.success("Link copied");
    } catch {
      toast.error("Could not copy link");
    }
  }

  function shareOnWhatsApp() {
    window.open(
      `https://wa.me/?text=${encodeURIComponent(`${document.title} ${window.location.href}`)}`,
      "_blank",
      "noopener,noreferrer",
    );
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label="Share this page"
          title="Share"
        >
          <Share2 />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-44">
        <DropdownMenuItem onSelect={() => void copyCurrentLink()}>
          <Copy />
          Copy link
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={shareOnWhatsApp}>
          <MessageCircle />
          Share on WhatsApp
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function WhatsAppButton() {
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      onClick={() =>
        window.open(
          `https://wa.me/?text=${encodeURIComponent(`${document.title} ${window.location.href}`)}`,
          "_blank",
          "noopener,noreferrer",
        )
      }
    >
      <Share2 />
      WhatsApp
    </Button>
  );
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
  if (!tag) {
    tag = document.createElement("meta");
    tag.setAttribute("property", property);
    document.head.appendChild(tag);
  }
  tag.setAttribute("content", content);
}
