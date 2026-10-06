import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { CalendarDays, QrCode } from "lucide-react";

import { supabase } from "@/integrations/supabase/client";
import { useMyOrg } from "@/lib/org";
import { DashboardContent, DashboardHeader } from "./dashboard";

export const Route = createFileRoute("/_authenticated/dashboard/checkin/")({
  head: () => ({ meta: [{ title: "Check-in — Dashboard" }] }),
  component: CheckinIndexPage,
});

function CheckinIndexPage() {
  const { org, loading } = useMyOrg();
  const navigate = useNavigate();

  const events = useQuery({
    queryKey: ["checkin-events", org?.id],
    enabled: !!org?.id,
    queryFn: async () => {
      const now = new Date().toISOString();
      const { data, error } = await supabase
        .from("events")
        .select(
          "id, title, slug, image_url, image_crop_url, starts_at, ends_at, sale_cutoff_at, status, deleted_at",
        )
        .eq("organization_id", org!.id)
        .eq("status", "published")
        .is("deleted_at", null)
        .gt("sale_cutoff_at", now)
        .order("starts_at", { ascending: true });
      if (error) throw error;
      return data ?? [];
    },
  });

  if (loading || !org) {
    return (
      <DashboardContent>
        <p className="text-sm text-muted-foreground">Loading...</p>
      </DashboardContent>
    );
  }

  return (
    <>
      <DashboardHeader eyebrow="Check-in" title="Select an event">
        <div className="flex items-center gap-2 rounded-lg border border-primary/20 bg-primary/5 px-3 py-1.5 text-xs font-medium text-primary">
          <QrCode className="size-3.5" />
          Check-in scanner
        </div>
      </DashboardHeader>

      <DashboardContent>
        {events.isLoading && (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3].map((i) => (
              <div
                key={i}
                className="animate-pulse overflow-hidden rounded-xl border border-border bg-card"
              >
                <div className="aspect-[4/3] bg-muted" />
                <div className="p-4 space-y-2">
                  <div className="h-4 w-3/4 rounded bg-muted" />
                  <div className="h-3 w-1/2 rounded bg-muted" />
                </div>
              </div>
            ))}
          </div>
        )}

        {!events.isLoading && events.data?.length === 0 && (
          <div className="flex min-h-64 flex-col items-center justify-center rounded-2xl border border-dashed border-border bg-card/40 p-8 text-center">
            <CalendarDays className="size-10 text-muted-foreground/40" />
            <p className="mt-4 font-display font-semibold text-foreground">
              No ongoing or upcoming published events
            </p>
            <p className="mt-2 max-w-xs text-sm text-muted-foreground">
              Publish an event to start checking guests in.
            </p>
          </div>
        )}

        {!events.isLoading && events.data && events.data.length > 0 && (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {events.data.map((event) => (
              <button
                key={event.id}
                type="button"
                onClick={() =>
                  navigate({
                    to: "/dashboard/checkin/$eventId",
                    params: { eventId: event.id },
                  })
                }
                className="group cursor-pointer overflow-hidden rounded-xl border border-border bg-card text-left transition hover:-translate-y-1 hover:border-primary/40 hover:shadow-md focus:outline-none focus:ring-2 focus:ring-primary"
              >
                <div className="relative flex aspect-[4/3] items-center justify-center overflow-hidden bg-muted">
                  {event.image_crop_url || event.image_url ? (
                    <img
                      src={event.image_crop_url || event.image_url || ""}
                      alt={`${event.title} flyer`}
                      className="size-full object-cover transition-transform group-hover:scale-105"
                    />
                  ) : (
                    <span className="font-display text-4xl text-muted-foreground">
                      {event.title[0] ?? "?"}
                    </span>
                  )}
                  {/* Scan overlay hint */}
                  <div className="absolute inset-0 flex items-center justify-center bg-black/40 opacity-0 transition-opacity group-hover:opacity-100">
                    <div className="flex items-center gap-2 rounded-full bg-white/90 px-4 py-2 text-sm font-semibold text-black shadow">
                      <QrCode className="size-4" />
                      Open check-in
                    </div>
                  </div>
                </div>
                <div className="p-4">
                  <h3 className="font-display text-lg font-semibold text-foreground">
                    {event.title}
                  </h3>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {new Date(event.starts_at).toLocaleDateString(undefined, {
                      weekday: "short",
                      month: "short",
                      day: "numeric",
                      year: "numeric",
                    })}
                  </p>
                </div>
              </button>
            ))}
          </div>
        )}
      </DashboardContent>
    </>
  );
}
