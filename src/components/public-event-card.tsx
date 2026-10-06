import { Link } from "@tanstack/react-router";

export type PublicEventCardData = {
  id: string;
  title: string;
  slug: string;
  image_url: string | null;
  image_crop_url: string | null;
  venue: string | null;
  starts_at: string;
  ticketTiers: { id: string; name: string; price: number }[];
};

type PublicEventCardProps = {
  event: PublicEventCardData;
  href: {
    to: "/o/$slug/events/$eventSlug";
    params: { slug: string; eventSlug: string };
  };
  photoCount: number;
  fallbackImage?: string | null;
};

export function PublicEventCard({ event, href, photoCount, fallbackImage }: PublicEventCardProps) {
  const bannerImage = event.image_crop_url || event.image_url || fallbackImage;
  const isPaid = event.ticketTiers.some((ticket) => Number(ticket.price) > 0);

  return (
    <Link
      {...href}
      className="org-event-card org-public-event-card group cursor-pointer overflow-hidden rounded-xl border transition hover:-translate-y-1 hover:shadow-md"
    >
      <div className="org-public-event-card-media relative flex aspect-[4/3] items-center justify-center overflow-hidden">
        {bannerImage ? (
          <img
            src={bannerImage}
            alt={`${event.title} flyer`}
            loading="lazy"
            decoding="async"
            className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
          />
        ) : (
          <span className="org-public-event-card-initial font-display text-4xl">
            {event.title[0] || "?"}
          </span>
        )}
      </div>
      <div className="p-4">
        <h3 className="org-public-event-card-title line-clamp-2 font-display text-xl">
          {event.title}
        </h3>
        <p className="org-public-event-card-muted mt-1 text-sm">{formatDate(event.starts_at)}</p>
        <p className="org-public-event-card-muted mt-1 truncate text-sm">
          {event.venue ?? "Venue to be announced"}
        </p>
        {photoCount > 0 ? (
          <div className="org-public-event-card-photo-count mt-4 flex items-center justify-between rounded-lg px-3 py-2">
            <span className="org-public-event-card-muted text-xs font-bold uppercase tracking-wider">
              Photos
            </span>
            <span className="org-public-event-card-accent text-lg font-black">{photoCount}</span>
          </div>
        ) : isPaid ? (
          <div className="org-public-event-card-prices mt-4 rounded-lg border px-3 py-2">
            <p className="org-public-event-card-accent text-[10px] font-bold uppercase tracking-wider">
              Ticket prices
            </p>
            {event.ticketTiers.map((ticket) => (
              <div key={ticket.id} className="mt-1 flex items-baseline justify-between gap-3">
                <span className="org-public-event-card-title truncate text-sm">{ticket.name}</span>
                <span className="org-public-event-card-accent shrink-0 text-lg font-black">
                  {formatGHS(ticket.price)}
                </span>
              </div>
            ))}
          </div>
        ) : event.ticketTiers.length > 0 ? (
          <div className="org-public-event-card-free mt-4 rounded-lg px-3 py-2 text-sm font-bold uppercase tracking-wider">
            Free entry
          </div>
        ) : (
          <div className="org-public-event-card-photo-count mt-4 rounded-lg px-3 py-2 text-sm">
            <span className="org-public-event-card-muted">Tickets available soon</span>
          </div>
        )}
      </div>
    </Link>
  );
}

function formatDate(value: string) {
  return new Date(value).toLocaleDateString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function formatGHS(value: number) {
  return `GHS ${Number(value).toLocaleString("en-GH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}
