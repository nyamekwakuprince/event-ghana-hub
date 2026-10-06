import { createFileRoute, Link, Outlet, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CalendarDays,
  ArrowLeft,
  Clock3,
  Edit3,
  ImagePlus,
  Plus,
  RotateCcw,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { supabase } from "@/integrations/supabase/client";
import { useMyOrg } from "@/lib/org";
import {
  getEventSaleCutoff,
  getScheduleChangeDeadline,
  isEventPast,
  isScheduleChangeLocked,
} from "@/lib/event-schedule";
import { DashboardContent, DashboardHeader } from "./dashboard";

export const Route = createFileRoute("/_authenticated/dashboard/events")({
  component: () => <Outlet />,
});

export type EventRecord = {
  id: string;
  title: string;
  slug: string;
  description: string | null;
  image_crop_url: string | null;
  image_url: string | null;
  venue: string | null;
  starts_at: string;
  ends_at: string;
  original_scheduled_date: string;
  sale_cutoff_at: string;
  status: "draft" | "published";
  deleted_at: string | null;
};

type Tier = {
  id?: string;
  quantity_sold?: number;
  name: string;
  price: string;
  quantity: string;
  admits_per_ticket: string;
};

const emptyTier = (): Tier => ({
  name: "",
  price: "0",
  quantity: "100",
  admits_per_ticket: "1",
});

export function EventsSummaryPage() {
  const { org, role, loading } = useMyOrg();
  const canManage = role === "org_owner" || role === "org_member";
  const events = useQuery({
    queryKey: ["organization-event-summary", org?.id],
    enabled: !!org?.id,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("events")
        .select("sale_cutoff_at, status")
        .eq("organization_id", org!.id)
        .is("deleted_at", null);
      if (error) throw error;
      const now = Date.now();
      const rows = data ?? [];
      const publishedEvents = rows.filter((event) => event.status === "published");
      const upcomingEvents = publishedEvents.filter(
        (event) => !isEventPast(event.sale_cutoff_at, now),
      );
      return {
        upcoming: upcomingEvents.length,
        allDrafts: rows.filter((event) => event.status === "draft").length,
        past: publishedEvents.filter((event) => isEventPast(event.sale_cutoff_at, now))
          .length,
      };
    },
  });
  if (loading || !org)
    return (
      <DashboardContent>
        <p className="text-sm text-muted-foreground">Loading events...</p>
      </DashboardContent>
    );
  return (
    <>
      <DashboardHeader eyebrow="Events" title="Event overview">
        {canManage && (
          <Button asChild>
            <Link to="/dashboard/events/new">
              <Plus />
              New event
            </Link>
          </Button>
        )}
      </DashboardHeader>
      <DashboardContent>
        <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
          <Link
            to="/dashboard/events/upcoming"
            className="group block rounded-2xl border border-border bg-card p-6 text-card-foreground shadow-soft transition hover:-translate-y-1 hover:border-primary/40 hover:shadow-md sm:p-8"
          >
            <div className="flex items-start justify-between">
              <div>
                <p className="text-sm font-medium text-muted-foreground">Upcoming events</p>
                <p className="mt-5 font-display text-4xl font-semibold">
                  {events.isLoading ? "—" : (events.data?.upcoming ?? 0)}
                </p>
                <p className="mt-3 flex items-center gap-1 text-sm font-semibold text-primary">
                  View events{" "}
                  <ArrowLeft className="size-4 rotate-180 transition-transform group-hover:translate-x-1" />
                </p>
              </div>
              <CalendarDays className="size-7 text-primary" />
            </div>
          </Link>
          <Link
            to="/dashboard/events/past"
            className="group block rounded-2xl border border-border bg-card p-6 text-card-foreground shadow-soft transition hover:-translate-y-1 hover:border-primary/40 hover:shadow-md sm:p-8"
          >
            <div className="flex items-start justify-between">
              <div>
                <p className="text-sm font-medium text-muted-foreground">Past events</p>
                <p className="mt-5 font-display text-4xl font-semibold">
                  {events.isLoading ? "—" : (events.data?.past ?? 0)}
                </p>
                <p className="mt-3 flex items-center gap-1 text-sm font-semibold text-primary">
                  View events{" "}
                  <ArrowLeft className="size-4 rotate-180 transition-transform group-hover:translate-x-1" />
                </p>
              </div>
              <Clock3 className="size-7 text-primary" />
            </div>
          </Link>
          <Link
            to="/dashboard/events/drafts"
            className="group block rounded-2xl border border-border bg-card p-6 text-card-foreground shadow-soft transition hover:-translate-y-1 hover:border-primary/40 hover:shadow-md sm:p-8"
          >
            <div className="flex items-start justify-between">
              <div>
                <p className="text-sm font-medium text-muted-foreground">Drafts</p>
                <p className="mt-5 font-display text-4xl font-semibold">
                  {events.isLoading ? "—" : (events.data?.allDrafts ?? 0)}
                </p>
                <p className="mt-3 flex items-center gap-1 text-sm font-semibold text-primary">
                  View drafts{" "}
                  <ArrowLeft className="size-4 rotate-180 transition-transform group-hover:translate-x-1" />
                </p>
              </div>
              <Edit3 className="size-7 text-primary" />
            </div>
          </Link>
        </div>
      </DashboardContent>
    </>
  );
}

export function EventsListPage({ filter }: { filter: "upcoming" | "past" | "drafts" | "trash" }) {
  const { org, role, loading } = useMyOrg();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [confirmDelete, setConfirmDelete] = useState<EventRecord | null>(null);
  const canManage = role === "org_owner" || role === "org_member";
  const events = useQuery({
    queryKey: ["organization-events", org?.id, filter],
    enabled: !!org?.id,
    queryFn: async (): Promise<EventRecord[]> => {
      let query = supabase
        .from("events")
        .select(
          "id, title, slug, description, image_url, image_crop_url, venue, starts_at, ends_at, original_scheduled_date, sale_cutoff_at, status, deleted_at",
        )
        .eq("organization_id", org!.id);
      if (filter === "trash") query = query.not("deleted_at", "is", null);
      else {
        query = query.is("deleted_at", null);
        if (filter === "drafts") query = query.eq("status", "draft");
        else {
          const now = new Date().toISOString();
          query = query.eq("status", "published");
          query =
            filter === "upcoming"
              ? query.gt("sale_cutoff_at", now)
              : query.lte("sale_cutoff_at", now);
        }
      }
      const { data, error } = await query.order(filter === "trash" ? "deleted_at" : "starts_at", {
        ascending: filter === "upcoming",
      });
      if (error) throw error;
      return (data ?? []) as EventRecord[];
    },
  });
  const updateEvent = useMutation({
    mutationFn: async ({
      id,
      values,
    }: {
      id: string;
      values: { status?: "draft" | "published"; deleted_at?: string | null };
    }) => {
      const { error } = await supabase
        .from("events")
        .update(values)
        .eq("id", id)
        .eq("organization_id", org!.id);
      if (error) throw error;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["organization-events", org?.id] });
      void queryClient.invalidateQueries({ queryKey: ["organization-event-summary", org?.id] });
      setConfirmDelete(null);
    },
    onError: (error: Error) => toast.error(error.message),
  });
  const publishEvent = useMutation({
    mutationFn: async (eventId: string) => {
      if (!org) throw new Error("Organization not found");
      const { count, error: tiersError } = await supabase
        .from("ticket_tiers")
        .select("id", { count: "exact", head: true })
        .eq("event_id", eventId);
      if (tiersError) throw tiersError;
      if (!count) throw new Error("Add at least one ticket tier before publishing.");
      const { error } = await supabase
        .from("events")
        .update({ status: "published" })
        .eq("id", eventId)
        .eq("organization_id", org.id)
        .eq("status", "draft")
        .is("deleted_at", null);
      if (error) throw error;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["organization-events", org?.id] });
      void queryClient.invalidateQueries({ queryKey: ["organization-event-summary", org?.id] });
      toast.success("Event published");
    },
    onError: (error: Error) => toast.error(error.message),
  });
  const permanentlyDeleteEvent = useMutation({
    mutationFn: async (eventId: string) => {
      if (!org) throw new Error("Organization not found");
      const [ticketsResult, ordersResult] = await Promise.all([
        supabase
          .from("tickets")
          .select("id", { count: "exact", head: true })
          .eq("event_id", eventId),
        supabase
          .from("orders")
          .select("id", { count: "exact", head: true })
          .eq("event_id", eventId),
      ]);
      if (ticketsResult.error) throw ticketsResult.error;
      if (ordersResult.error) throw ordersResult.error;
      if ((ticketsResult.count ?? 0) > 0 || (ordersResult.count ?? 0) > 0) {
        throw new Error(
          "This event has ticket or order history and cannot be permanently deleted.",
        );
      }
      const { data, error } = await supabase
        .from("events")
        .delete()
        .eq("id", eventId)
        .eq("organization_id", org.id)
        .not("deleted_at", "is", null)
        .select("id")
        .maybeSingle();
      if (error?.code === "23503") {
        throw new Error(
          "This event has ticket or order history and cannot be permanently deleted.",
        );
      }
      if (error) throw error;
      if (!data) throw new Error("This event is no longer in Trash.");
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["organization-events", org?.id] });
      void queryClient.invalidateQueries({ queryKey: ["organization-event-summary", org?.id] });
      setConfirmDelete(null);
      toast.success("Event permanently deleted");
    },
    onError: (error: Error) => toast.error(error.message),
  });
  if (loading || !org)
    return (
      <DashboardContent>
        <p className="text-sm text-muted-foreground">Loading events...</p>
      </DashboardContent>
    );
  const title =
    filter === "upcoming"
      ? "Upcoming events"
      : filter === "past"
        ? "Past events"
        : filter === "drafts"
          ? "Draft events"
          : "Deleted events";
  const eventRows = events.data ?? [];
  const publishedUpcoming = eventRows.filter((event) => event.status === "published");
  const draftUpcoming = eventRows.filter((event) => event.status === "draft");
  const renderEventCards = (rows: EventRecord[]) => (
    <div className="grid items-stretch gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {rows.map((event) => (
        <EventCard
          key={event.id}
          event={event}
          trash={filter === "trash"}
          canManage={canManage}
          canPublish={filter === "drafts"}
          publishPending={publishEvent.isPending}
          onOpen={() =>
            navigate({ to: "/dashboard/events/$eventId", params: { eventId: event.id } })
          }
          onEdit={() =>
            navigate({ to: "/dashboard/events/$eventId/edit", params: { eventId: event.id } })
          }
          onTrash={() => setConfirmDelete(event)}
          onPublish={() => publishEvent.mutate(event.id)}
          onUpdate={(values) => updateEvent.mutate({ id: event.id, values })}
        />
      ))}
    </div>
  );
  return (
    <>
      <DashboardHeader eyebrow="Events" title={title}>
        <div className="flex gap-2">
          <Link
            to="/dashboard/events"
            className="inline-flex h-9 items-center gap-2 rounded-md border border-input px-3 text-sm font-medium"
          >
            <ArrowLeft className="size-4" />
            Event summary
          </Link>
          {filter !== "trash" && canManage && (
            <Button asChild>
              <Link to="/dashboard/events/new">
                <Plus />
                New event
              </Link>
            </Button>
          )}
        </div>
      </DashboardHeader>
      <DashboardContent>
        {events.isLoading && <p className="text-sm text-muted-foreground">Loading events...</p>}
        {!events.isLoading && events.data?.length === 0 && (
          <EmptyEvents
            trash={filter === "trash"}
            drafts={filter === "drafts"}
            onCreate={() => void navigate({ to: "/dashboard/events/new" })}
          />
        )}
        {filter === "upcoming" && !events.isLoading && eventRows.length > 0 ? (
          <div className="space-y-8">
            {[
              { title: "Published", rows: publishedUpcoming },
              { title: "Drafts", rows: draftUpcoming },
            ].map(({ title: sectionTitle, rows }) => (
              <section key={sectionTitle} className="space-y-3">
                <div className="flex items-center gap-2">
                  <h2 className="font-display text-xl font-semibold">{sectionTitle}</h2>
                  <span className="text-sm text-muted-foreground">{rows.length}</span>
                </div>
                {rows.length > 0 ? (
                  renderEventCards(rows)
                ) : (
                  <p className="text-sm text-muted-foreground">
                    No {sectionTitle.toLowerCase()} upcoming events.
                  </p>
                )}
              </section>
            ))}
          </div>
        ) : filter !== "upcoming" ? (
          renderEventCards(eventRows)
        ) : null}
      </DashboardContent>
      <AlertDialog
        open={!!confirmDelete}
        onOpenChange={(open) => {
          if (!open && !updateEvent.isPending && !permanentlyDeleteEvent.isPending)
            setConfirmDelete(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {filter === "trash" ? "Delete event permanently?" : "Move event to trash?"}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {filter === "trash"
                ? `${confirmDelete?.title} will be permanently deleted. Events with ticket or order history cannot be deleted to preserve those records.`
                : `${confirmDelete?.title} will be hidden from the public site and can be restored from Trash for 30 days.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={updateEvent.isPending || permanentlyDeleteEvent.isPending}>
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={updateEvent.isPending || permanentlyDeleteEvent.isPending}
              onClick={(event) => {
                event.preventDefault();
                if (!confirmDelete) return;
                if (filter === "trash") permanentlyDeleteEvent.mutate(confirmDelete.id);
                else
                  updateEvent.mutate({
                    id: confirmDelete.id,
                    values: { deleted_at: new Date().toISOString() },
                  });
              }}
            >
              {permanentlyDeleteEvent.isPending
                ? "Deleting..."
                : updateEvent.isPending
                  ? "Moving..."
                  : filter === "trash"
                    ? "Delete permanently"
                    : "Move to trash"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

export function EventDetailPage({ eventId }: { eventId: string }) {
  const { org, role, loading } = useMyOrg();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const canManage = role === "org_owner" || role === "org_member";
  const event = useQuery({
    queryKey: ["organization-event-detail", org?.id, eventId],
    enabled: !!org?.id,
    queryFn: async (): Promise<EventRecord | null> => {
      const { data, error } = await supabase
        .from("events")
        .select(
          "id, title, slug, description, image_url, image_crop_url, venue, starts_at, ends_at, original_scheduled_date, sale_cutoff_at, status, deleted_at",
        )
        .eq("organization_id", org!.id)
        .eq("id", eventId)
        .is("deleted_at", null)
        .maybeSingle();
      if (error) throw error;
      return data as EventRecord | null;
    },
  });
  const tiers = useQuery({
    queryKey: ["event-detail-tiers", eventId],
    enabled: !!event.data?.id,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("ticket_tiers")
        .select("id, name, price, quantity, capacity, quantity_sold, admits_per_ticket")
        .eq("event_id", eventId)
        .order("created_at");
      if (error) throw error;
      return data ?? [];
    },
  });
  const trashEvent = useMutation({
    mutationFn: async () => {
      if (!org) throw new Error("Organization not found");
      const { error } = await supabase
        .from("events")
        .update({ deleted_at: new Date().toISOString() })
        .eq("id", eventId)
        .eq("organization_id", org.id);
      if (error) throw error;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["organization-events", org?.id] });
      void queryClient.invalidateQueries({ queryKey: ["organization-event-summary", org?.id] });
      toast.success("Event moved to Trash");
      void navigate({ to: "/dashboard/events" });
    },
    onError: (error: Error) => toast.error(error.message),
  });
  if (loading || event.isLoading)
    return (
      <DashboardContent>
        <p className="text-sm text-muted-foreground">Loading event...</p>
      </DashboardContent>
    );
  if (event.isError || !event.data)
    return (
      <DashboardContent>
        <p className="text-sm text-muted-foreground">This event is unavailable.</p>
        <Button asChild variant="outline" className="mt-4">
          <Link to="/dashboard/events">Back to events</Link>
        </Button>
      </DashboardContent>
    );
  const current = event.data;
  const past = isEventPast(current.sale_cutoff_at);
  const soldCount = (tiers.data ?? []).reduce(
    (sum, tier) => sum + Number(tier.quantity_sold || 0),
    0,
  );
  const capacityTotal = (tiers.data ?? []).reduce(
    (sum, tier) => sum + Number(tier.capacity ?? tier.quantity ?? 0),
    0,
  );
  return (
    <>
      <DashboardHeader eyebrow="Events" title={current.title}>
        <div className="flex flex-wrap gap-2">
          <Link
            to={
              past
                ? "/dashboard/events/past"
                : current.status === "draft"
                  ? "/dashboard/events/drafts"
                  : "/dashboard/events/upcoming"
            }
            className="inline-flex h-9 items-center gap-2 rounded-md border border-input px-3 text-sm font-medium"
          >
            <ArrowLeft className="size-4" />
            Back to events
          </Link>
          {canManage && (
            <>
              <Button variant="outline" asChild>
                <Link to="/dashboard/events/$eventId/edit" params={{ eventId }}>
                  Edit
                </Link>
              </Button>
              <Button variant="destructive" onClick={() => setConfirmDelete(true)}>
                Delete
              </Button>
            </>
          )}
        </div>
      </DashboardHeader>
      <DashboardContent>
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1.4fr)_minmax(18rem,0.8fr)]">
          <section className="space-y-5">
            <img
              src={current.image_crop_url || current.image_url || ""}
              alt={current.image_url || current.image_crop_url ? `${current.title} flyer` : ""}
              className="aspect-[4/3] w-full rounded-2xl border border-border bg-muted object-cover"
            />
            <div>
              <div className="flex flex-wrap items-center gap-3">
                <h2 className="font-display text-2xl font-semibold">Event details</h2>
                <Badge variant={current.status === "published" ? "default" : "secondary"}>
                  {current.status}
                </Badge>
              </div>
              <p className="mt-3 whitespace-pre-wrap text-sm leading-relaxed text-muted-foreground">
                {current.description || "No description yet."}
              </p>
              <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
                <div>
                  <dt className="text-xs font-semibold uppercase text-muted-foreground">
                    Date and time
                  </dt>
                  <dd className="mt-1">{new Date(current.starts_at).toLocaleString()}</dd>
                </div>
                <div>
                  <dt className="text-xs font-semibold uppercase text-muted-foreground">Venue</dt>
                  <dd className="mt-1">{current.venue || "Venue to be announced"}</dd>
                </div>
              </dl>
            </div>
          </section>
          <section className="space-y-5">
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-xl border border-border bg-card p-4">
                <p className="text-xs font-semibold uppercase text-muted-foreground">
                  Tickets sold
                </p>
                <p className="mt-2 font-display text-3xl font-semibold">{soldCount}</p>
              </div>
              <div className="rounded-xl border border-border bg-card p-4">
                <p className="text-xs font-semibold uppercase text-muted-foreground">Capacity</p>
                <p className="mt-2 font-display text-3xl font-semibold">{capacityTotal}</p>
              </div>
            </div>
            <div>
              <h2 className="font-display text-xl font-semibold">Ticket tiers</h2>
              <div className="mt-3 divide-y divide-border rounded-xl border border-border bg-card px-4">
                {tiers.data?.map((tier) => (
                  <div key={tier.id} className="flex items-center justify-between gap-3 py-3">
                    <div>
                      <p className="font-medium">{tier.name}</p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {tier.quantity_sold} sold · {tier.capacity ?? tier.quantity} capacity ·{" "}
                        {tier.admits_per_ticket} admit(s) per ticket
                      </p>
                    </div>
                    <p className="shrink-0 text-sm font-semibold">
                      {Number(tier.price) === 0 ? "Free" : `GHS ${Number(tier.price).toFixed(2)}`}
                    </p>
                  </div>
                ))}
                {!tiers.isLoading && tiers.data?.length === 0 && (
                  <p className="py-5 text-sm text-muted-foreground">No ticket tiers added.</p>
                )}
              </div>
            </div>
          </section>
        </div>
      </DashboardContent>
      <AlertDialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Move event to trash?</AlertDialogTitle>
            <AlertDialogDescription>
              {current.title} will be hidden from the public site and can be restored from Trash for
              30 days.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={trashEvent.isPending}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              disabled={trashEvent.isPending}
              onClick={(clickEvent) => {
                clickEvent.preventDefault();
                trashEvent.mutate();
              }}
            >
              {trashEvent.isPending ? "Moving..." : "Move to trash"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

export function EventCreatePage() {
  const { org, role, loading } = useMyOrg();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const canManage = role === "org_owner" || role === "org_member";
  if (loading || !org)
    return (
      <DashboardContent>
        <p className="text-sm text-muted-foreground">Loading events...</p>
      </DashboardContent>
    );
  if (!canManage)
    return (
      <DashboardContent>
        <p className="text-sm text-muted-foreground">You don’t have permission to create events.</p>
        <Button asChild variant="outline" className="mt-4">
          <Link to="/dashboard/events">Back to events</Link>
        </Button>
      </DashboardContent>
    );
  return (
    <>
      <DashboardHeader eyebrow="Events" title="New event">
        <Button variant="outline" asChild>
          <Link to="/dashboard/events">Cancel</Link>
        </Button>
      </DashboardHeader>
      <DashboardContent>
        <EventForm
          orgId={org.id}
          event={null}
          onClose={() => void navigate({ to: "/dashboard/events" })}
          onSaved={() => {
            void queryClient.invalidateQueries({ queryKey: ["organization-events", org.id] });
            void queryClient.invalidateQueries({
              queryKey: ["organization-event-summary", org.id],
            });
            void navigate({ to: "/dashboard/events", replace: true });
          }}
        />
      </DashboardContent>
    </>
  );
}

export function EventEditPage({ eventId }: { eventId: string }) {
  const { org, role, loading } = useMyOrg();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const canManage = role === "org_owner" || role === "org_member";
  const event = useQuery({
    queryKey: ["organization-event-detail", org?.id, eventId],
    enabled: !!org?.id,
    queryFn: async (): Promise<EventRecord | null> => {
      const { data, error } = await supabase
        .from("events")
        .select(
          "id, title, slug, description, image_url, image_crop_url, venue, starts_at, ends_at, original_scheduled_date, sale_cutoff_at, status, deleted_at",
        )
        .eq("organization_id", org!.id)
        .eq("id", eventId)
        .is("deleted_at", null)
        .maybeSingle();
      if (error) throw error;
      return data as EventRecord | null;
    },
  });
  if (loading || event.isLoading)
    return (
      <DashboardContent>
        <p className="text-sm text-muted-foreground">Loading event...</p>
      </DashboardContent>
    );
  if (!canManage || event.isError || !event.data)
    return (
      <DashboardContent>
        <p className="text-sm text-muted-foreground">This event cannot be edited.</p>
        <Button asChild variant="outline" className="mt-4">
          <Link to="/dashboard/events">Back to events</Link>
        </Button>
      </DashboardContent>
    );
  return (
    <>
      <DashboardHeader eyebrow="Events" title={`Edit ${event.data.title}`}>
        <Button variant="outline" asChild>
          <Link to="/dashboard/events/$eventId" params={{ eventId }}>
            Cancel
          </Link>
        </Button>
      </DashboardHeader>
      <DashboardContent>
        <EventForm
          orgId={org!.id}
          event={event.data}
          onClose={() => void navigate({ to: "/dashboard/events/$eventId", params: { eventId } })}
          onSaved={() => {
            void queryClient.invalidateQueries({ queryKey: ["organization-events", org!.id] });
            void queryClient.invalidateQueries({
              queryKey: ["organization-event-summary", org!.id],
            });
            void queryClient.invalidateQueries({
              queryKey: ["organization-event-detail", org!.id, eventId],
            });
            void navigate({ to: "/dashboard/events/$eventId", params: { eventId }, replace: true });
          }}
        />
      </DashboardContent>
    </>
  );
}

function EventCard({
  event,
  trash,
  canManage,
  canPublish,
  publishPending,
  onOpen,
  onEdit,
  onTrash,
  onPublish,
  onUpdate,
}: {
  event: EventRecord;
  trash: boolean;
  canManage: boolean;
  canPublish: boolean;
  publishPending: boolean;
  onOpen: () => void;
  onEdit: () => void;
  onTrash: () => void;
  onPublish: () => void;
  onUpdate: (values: { status?: "draft" | "published"; deleted_at?: string | null }) => void;
}) {
  if (!trash) {
    return (
      <div
        role="link"
        tabIndex={0}
        onClick={onOpen}
        onKeyDown={(keyEvent) => {
          if (keyEvent.target !== keyEvent.currentTarget) return;
          if (keyEvent.key === "Enter" || keyEvent.key === " ") {
            keyEvent.preventDefault();
            onOpen();
          }
        }}
        className="group cursor-pointer overflow-hidden rounded-xl border border-border bg-card focus:outline-none focus:ring-2 focus:ring-primary"
      >
        <div className="relative flex aspect-[4/3] items-center justify-center overflow-hidden bg-muted">
          {event.image_crop_url || event.image_url ? (
            <img
              src={event.image_crop_url || event.image_url || ""}
              alt={`${event.title} flyer`}
              className="size-full object-cover"
            />
          ) : (
            <span className="font-display text-4xl text-muted-foreground">
              {event.title[0] || "?"}
            </span>
          )}
          {canManage && (
            <div className="absolute inset-0 flex items-end justify-end gap-2 bg-black/30 p-3 opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100">
              {canPublish && (
                <Button
                  type="button"
                  disabled={publishPending}
                  onClick={(clickEvent) => {
                    clickEvent.stopPropagation();
                    onPublish();
                  }}
                  className="rounded-full border border-border bg-card px-4 py-1.5 text-sm text-foreground hover:bg-secondary disabled:cursor-not-allowed disabled:border-border disabled:text-muted-foreground"
                >
                  {publishPending ? "Publishing..." : "Publish"}
                </Button>
              )}
              <Button
                type="button"
                onClick={(clickEvent) => {
                  clickEvent.stopPropagation();
                  onEdit();
                }}
                className="rounded-full border border-border bg-card px-4 py-1.5 text-sm text-foreground hover:bg-secondary"
              >
                Edit
              </Button>
              <Button
                type="button"
                onClick={(clickEvent) => {
                  clickEvent.stopPropagation();
                  onTrash();
                }}
                className="rounded-full bg-primary px-4 py-1.5 text-sm text-primary-foreground hover:brightness-95 disabled:cursor-not-allowed disabled:bg-muted disabled:text-muted-foreground"
              >
                Delete
              </Button>
            </div>
          )}
        </div>
        <div className="p-4">
          <h3 className="font-display text-lg text-foreground">{event.title}</h3>
          <p className="mt-1 text-sm text-muted-foreground">
            {new Date(event.starts_at).toLocaleDateString(undefined, {
              weekday: "short",
              month: "short",
              day: "numeric",
              year: "numeric",
            })}
          </p>
        </div>
      </div>
    );
  }

  return (
    <article className="group overflow-hidden rounded-xl border border-border bg-card">
      <div className="relative flex aspect-[4/3] items-center justify-center overflow-hidden bg-muted">
        {event.image_crop_url || event.image_url ? (
          <img
            src={event.image_crop_url || event.image_url || ""}
            alt={`${event.title} flyer`}
            className="size-full object-cover"
          />
        ) : (
          <span className="font-display text-4xl text-muted-foreground">
            {event.title[0] || "?"}
          </span>
        )}
        {canManage && (
          <div className="absolute inset-0 flex items-end justify-end gap-2 bg-black/30 p-3 opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100">
            <Button
              type="button"
              onClick={() => onUpdate({ deleted_at: null })}
              className="rounded-full border border-border bg-card px-4 py-1.5 text-sm text-foreground hover:bg-secondary"
            >
              <RotateCcw />
              Restore
            </Button>
            <Button
              type="button"
              onClick={onTrash}
              className="rounded-full bg-destructive px-4 py-1.5 text-sm text-destructive-foreground hover:brightness-95"
            >
              <Trash2 />
              Delete
            </Button>
          </div>
        )}
      </div>
      <div className="p-4">
        <h3 className="font-display text-lg text-foreground">{event.title}</h3>
        <p className="mt-1 text-sm text-muted-foreground">
          {new Date(event.starts_at).toLocaleDateString(undefined, {
            weekday: "short",
            month: "short",
            day: "numeric",
            year: "numeric",
          })}
        </p>
      </div>
    </article>
  );
}

function EmptyEvents({
  trash,
  drafts,
  onCreate,
}: {
  trash: boolean;
  drafts: boolean;
  onCreate: () => void;
}) {
  return (
    <div className="surface-card mb-5 flex min-h-48 flex-col items-center justify-center p-6 text-center">
      <CalendarDays className="text-primary" />
      <h2 className="mt-3 font-display font-semibold">
        {trash ? "Trash is empty" : drafts ? "No drafts yet" : "No events yet"}
      </h2>
      <p className="mt-1 text-sm text-muted-foreground">
        {trash
          ? "Deleted events remain here for 30 days."
          : drafts
            ? "Save an event as a draft to finish and publish it later."
            : "Create your first event to start selling tickets."}
      </p>
      {!trash && (
        <Button className="mt-4" onClick={onCreate}>
          <Plus />
          Create event
        </Button>
      )}
    </div>
  );
}

export function EventForm({
  orgId,
  event,
  onClose,
  onSaved,
}: {
  orgId: string;
  event: EventRecord | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const scheduleLocked = !!event && isScheduleChangeLocked(event.original_scheduled_date);
  const existingTiers = useQuery({
    queryKey: ["event-ticket-tiers", event?.id],
    enabled: !!event?.id,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("ticket_tiers")
        .select("id, name, price, quantity, capacity, quantity_sold, admits_per_ticket")
        .eq("event_id", event!.id)
        .order("created_at");
      if (error) throw error;
      return data ?? [];
    },
  });
  const [title, setTitle] = useState(event?.title ?? "");
  const [slug, setSlug] = useState(event?.slug ?? "");
  const [description, setDescription] = useState(event?.description ?? "");
  const [venue, setVenue] = useState(event?.venue ?? "");
  const [startsAt, setStartsAt] = useState(toLocalInput(event?.starts_at));
  const [originalImage, setOriginalImage] = useState<File | null>(null);
  const [image, setImage] = useState<File | null>(null);
  const [cropSource, setCropSource] = useState<string | null>(null);
  const [cropZoom, setCropZoom] = useState(1);
  const [cropX, setCropX] = useState(50);
  const [cropY, setCropY] = useState(50);
  const [tiers, setTiers] = useState<Tier[]>([emptyTier()]);
  const [freeEvent, setFreeEvent] = useState(false);
  const [confirmFreeEvent, setConfirmFreeEvent] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!existingTiers.data) return;
    const loadedTiers = existingTiers.data.map((tier) => ({
      id: tier.id,
      quantity_sold: tier.quantity_sold,
      name: tier.name,
      price: String(tier.price),
      quantity: String(tier.quantity),
      admits_per_ticket: String(tier.admits_per_ticket),
    }));
    setTiers(loadedTiers.length ? loadedTiers : [emptyTier()]);
    setFreeEvent(
      loadedTiers.length === 1 &&
        loadedTiers[0]?.name === "General Admission" &&
        loadedTiers[0]?.price === "0" &&
        loadedTiers[0]?.admits_per_ticket === "1",
    );
  }, [existingTiers.data]);

  function enableFreeEvent() {
    const hasManualTiers = tiers.some(
      (tier) => tier.name.trim() || Number(tier.price) > 0 || Number(tier.quantity) !== 100,
    );
    if (hasManualTiers) {
      setConfirmFreeEvent(true);
      return;
    }
    setFreeEvent(true);
    setTiers([freeTier(tiers[0]?.quantity || "100", tiers[0])]);
  }

  function confirmFree() {
    setFreeEvent(true);
    setTiers([freeTier(tiers[0]?.quantity || "100", tiers[0])]);
    setConfirmFreeEvent(false);
  }

  async function save(eventForm: React.FormEvent<HTMLFormElement>) {
    eventForm.preventDefault();
    if (event && (existingTiers.isLoading || existingTiers.isError || !existingTiers.data)) {
      toast.error("Ticket tiers have not loaded yet. Please try saving again.");
      return;
    }
    if (!title.trim() || !startsAt || Number.isNaN(new Date(startsAt).getTime())) {
      toast.error("Add a title and valid event date and time.");
      return;
    }
    const submitter = (eventForm.nativeEvent as SubmitEvent).submitter;
    const publishOnSave = submitter instanceof HTMLButtonElement && submitter.value === "publish";
    const startAt = new Date(startsAt);
    const endAt = getEventSaleCutoff(startAt);
    const tiersToSave = freeEvent ? [freeTier(tiers[0]?.quantity || "100", tiers[0])] : tiers;
    const namedTiers = tiersToSave.filter((tier) => tier.name.trim());
    if (namedTiers.some((tier) => Number(tier.quantity) < Number(tier.quantity_sold ?? 0))) {
      toast.error("A ticket tier’s quantity cannot be lower than the number already sold.");
      return;
    }
    const tierIdsToKeep = new Set(namedTiers.flatMap((tier) => (tier.id ? [tier.id] : [])));
    const removedSoldTier = (existingTiers.data ?? []).find(
      (tier) => Number(tier.quantity_sold) > 0 && !tierIdsToKeep.has(tier.id),
    );
    if (removedSoldTier) {
      toast.error("Ticket tiers with tickets sold cannot be removed.");
      return;
    }
    setSaving(true);
    try {
      const eventSlug = await getUniqueEventSlug(orgId, slug || title, event?.id);
      const values = {
        organization_id: orgId,
        title: title.trim(),
        slug: eventSlug,
        description: description.trim() || null,
        venue: venue.trim() || null,
        starts_at: startAt.toISOString(),
        ends_at: endAt.toISOString(),
        status:
          publishOnSave && event?.status === "published"
            ? ("published" as const)
            : ("draft" as const),
        deleted_at: null as string | null,
      };
      let eventId = event?.id;
      if (eventId) {
        const { starts_at: _startsAt, ends_at: _endsAt, ...nonScheduleValues } = values;
        const { error } = await supabase
          .from("events")
          .update(
            scheduleLocked
              ? {
                  organization_id: nonScheduleValues.organization_id,
                  title: nonScheduleValues.title,
                  slug: nonScheduleValues.slug,
                  description: nonScheduleValues.description,
                  venue: nonScheduleValues.venue,
                  status: nonScheduleValues.status,
                  deleted_at: nonScheduleValues.deleted_at,
                }
              : values,
          )
          .eq("id", eventId);
        if (error) throw error;
      } else {
        const { data, error } = await supabase.from("events").insert({ ...values, original_scheduled_date: values.starts_at.slice(0, 10) }).select("id").single();
        if (error) throw error;
        if (!data) throw new Error("Event was not created.");
        eventId = data.id;
      }
      if (originalImage) {
        const originalPath = `${orgId}/${eventId}/${crypto.randomUUID()}-original-${originalImage.name.replace(/[^a-z0-9.\-_]/gi, "-")}`;
        const { error } = await supabase.storage
          .from("event-images")
          .upload(originalPath, originalImage, { contentType: originalImage.type });
        if (error) throw error;
        const { error: updateError } = await supabase
          .from("events")
          .update({
            image_url: `${import.meta.env["VITE_SUPABASE_URL"]}/storage/v1/object/public/event-images/${originalPath}`,
          })
          .eq("id", eventId);
        if (updateError) throw updateError;
      }
      if (image) {
        const cropPath = `${orgId}/${eventId}/${crypto.randomUUID()}-crop-${image.name.replace(/[^a-z0-9.\-_]/gi, "-")}`;
        const { error } = await supabase.storage
          .from("event-images")
          .upload(cropPath, image, { contentType: image.type });
        if (error) throw error;
        const { error: updateError } = await supabase
          .from("events")
          .update({
            image_crop_url: `${import.meta.env["VITE_SUPABASE_URL"]}/storage/v1/object/public/event-images/${cropPath}`,
          })
          .eq("id", eventId);
        if (updateError) throw updateError;
      }
      if (!eventId) throw new Error("Event could not be created");
      const existingTierIds = new Set((existingTiers.data ?? []).map((tier) => tier.id));
      for (const tier of namedTiers) {
        const tierValues = {
          name: tier.name.trim(),
          price: Number(tier.price) || 0,
          quantity: Number(tier.quantity) || 1,
          capacity: Number(tier.quantity) || 1,
          admits_per_ticket: Number(tier.admits_per_ticket) || 1,
        };
        if (tier.id && existingTierIds.has(tier.id)) {
          const { error } = await supabase
            .from("ticket_tiers")
            .update(tierValues)
            .eq("event_id", eventId)
            .eq("id", tier.id);
          if (error) throw error;
        } else {
          const { error } = await supabase
            .from("ticket_tiers")
            .insert({ ...tierValues, event_id: eventId });
          if (error) throw error;
        }
      }
      for (const tier of existingTiers.data ?? []) {
        if (!tierIdsToKeep.has(tier.id)) {
          const { error } = await supabase
            .from("ticket_tiers")
            .delete()
            .eq("event_id", eventId)
            .eq("id", tier.id);
          if (error) throw error;
        }
      }
      if (publishOnSave) {
        const { count, error: tiersError } = await supabase
          .from("ticket_tiers")
          .select("id", { count: "exact", head: true })
          .eq("event_id", eventId);
        if (tiersError) throw tiersError;
        if (!count) throw new Error("Add at least one ticket tier before publishing.");
        const { error } = await supabase
          .from("events")
          .update({ status: "published" })
          .eq("id", eventId)
          .eq("organization_id", orgId);
        if (error) throw error;
      }
      toast.success(
        publishOnSave
          ? "Event published"
          : event
            ? "Event updated as draft"
            : "Event saved as draft",
      );
      onSaved();
    } catch (error) {
      toast.error(getEventSaveErrorMessage(error));
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="surface-card mb-6 p-5 sm:p-6">
      <div className="mb-5 flex items-center justify-between">
        <h2 className="font-display text-lg font-semibold">{event ? "Edit event" : "New event"}</h2>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={onClose}
          aria-label="Close event form"
        >
          <X />
        </Button>
      </div>
      <form className="space-y-5" onSubmit={save}>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="event-title">Title</Label>
            <Input
              id="event-title"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Accra Live Festival"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="event-slug">Slug</Label>
            <Input
              id="event-slug"
              value={slug}
              onChange={(e) => setSlug(e.target.value)}
              placeholder={slugify(title) || "accra-live-festival"}
            />
          </div>
          <div className="space-y-2 sm:col-span-2">
            <div className="flex items-center justify-between gap-3">
              <Label htmlFor="event-description">Description</Label>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() =>
                  setDescription(suggestDescription(title, venue, startsAt, freeEvent, tiers))
                }
              >
                <Sparkles />
                Suggest description
              </Button>
            </div>
            <Textarea
              id="event-description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={3}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="event-venue">Venue</Label>
            <Input
              id="event-venue"
              value={venue}
              onChange={(e) => setVenue(e.target.value)}
              placeholder="Labadi Beach Hotel"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="event-image">Event flyer</Label>
            <div className="flex items-center gap-2">
              <Input
                id="event-image"
                type="file"
                accept="image/*"
                onChange={(e) => {
                  const file = e.target.files?.[0] ?? null;
                  setOriginalImage(file);
                  setImage(null);
                  if (file) {
                    setCropSource(URL.createObjectURL(file));
                    setCropZoom(1);
                    setCropX(50);
                    setCropY(50);
                  }
                }}
              />
              <ImagePlus className="size-5 shrink-0 text-muted-foreground" />
            </div>
            {event?.image_url && !image && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  setCropSource(event.image_url);
                  setCropZoom(1);
                  setCropX(50);
                  setCropY(50);
                }}
              >
                <Edit3 />
                Adjust current flyer
              </Button>
            )}
            {image && (
              <p className="text-xs text-muted-foreground">
                Flyer selected. Adjust the crop before saving.
              </p>
            )}
          </div>
          <div className="space-y-2">
            <Label htmlFor="event-start">Date and time</Label>
            <Input
              id="event-start"
              type="datetime-local"
              required
              value={startsAt}
              onChange={(e) => setStartsAt(e.target.value)}
              disabled={scheduleLocked}
            />
            {scheduleLocked ? (
              <p className="text-xs text-muted-foreground">
                The original event-date change deadline has passed. The date and time are locked.
              </p>
            ) : event ? (
              <p className="text-xs text-muted-foreground">
                You can change the event date through{" "}
                {new Intl.DateTimeFormat("en-GH", {
                  dateStyle: "medium",
                  timeStyle: "short",
                  timeZone: "Africa/Accra",
                }).format(
                  getScheduleChangeDeadline(event.original_scheduled_date).getTime() - 60_000,
                )}{" "}
                Ghana time.
              </p>
            ) : null}
          </div>
        </div>
        <div className="flex items-center justify-between rounded-lg border border-border/70 bg-secondary/30 p-4">
          <div>
            <Label htmlFor="free-event" className="font-display font-semibold">
              Free event?
            </Label>
            <p className="mt-1 text-xs text-muted-foreground">
              Use one General Admission tier with no charge.
            </p>
          </div>
          <Switch
            id="free-event"
            checked={freeEvent}
            onCheckedChange={(checked) => (checked ? enableFreeEvent() : setFreeEvent(false))}
          />
        </div>
        {freeEvent ? (
          <div className="rounded-lg border border-border/70 bg-secondary/30 p-4">
            <Label htmlFor="free-capacity">General Admission capacity</Label>
            <Input
              id="free-capacity"
              className="mt-2 max-w-xs"
              type="number"
              min="1"
              value={tiers[0]?.quantity || "100"}
              onChange={(e) => setTiers([freeTier(e.target.value, tiers[0])])}
            />
            <p className="mt-1 text-xs text-muted-foreground">
              The free event will save one General Admission tier with price 0.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-semibold">Ticket tiers</h3>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setTiers((current) => [...current, emptyTier()])}
              >
                <Plus />
                Add tier
              </Button>
            </div>
            {tiers.map((tier, index) => (
              <TierEditor
                key={tier.id ?? index}
                tier={tier}
                index={index}
                onChange={(next) =>
                  setTiers((current) =>
                    current.map((item, itemIndex) => (itemIndex === index ? next : item)),
                  )
                }
                onRemove={() =>
                  setTiers((current) => current.filter((_, itemIndex) => itemIndex !== index))
                }
              />
            ))}
          </div>
        )}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button type="submit" name="intent" value="draft" variant="outline" disabled={saving}>
            {saving ? "Saving..." : "Save as Draft"}
          </Button>
          <Button type="submit" name="intent" value="publish" disabled={saving}>
            {saving ? "Publishing..." : "Publish"}
          </Button>
        </div>
      </form>
      <AlertDialog open={confirmFreeEvent} onOpenChange={setConfirmFreeEvent}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Replace ticket tiers?</AlertDialogTitle>
            <AlertDialogDescription>
              Switching to a free event will delete the existing ticket tiers and replace them with
              one General Admission tier. This cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep current tiers</AlertDialogCancel>
            <AlertDialogAction onClick={confirmFree}>Replace tiers</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <CropDialog
        open={!!cropSource}
        source={cropSource}
        zoom={cropZoom}
        x={cropX}
        y={cropY}
        onZoom={setCropZoom}
        onX={setCropX}
        onY={setCropY}
        onCancel={() => {
          setCropSource(null);
          setOriginalImage(null);
          setImage(null);
        }}
        onConfirm={(cropped) => {
          setImage(cropped);
          setCropSource(null);
        }}
      />
    </section>
  );
}

function CropDialog({
  open,
  source,
  zoom,
  x,
  y,
  onZoom,
  onX,
  onY,
  onCancel,
  onConfirm,
}: {
  open: boolean;
  source: string | null;
  zoom: number;
  x: number;
  y: number;
  onZoom: (value: number) => void;
  onX: (value: number) => void;
  onY: (value: number) => void;
  onCancel: () => void;
  onConfirm: (file: File) => void;
}) {
  async function crop() {
    if (!source) return;
    const image = await loadImage(source);
    const targetWidth = 1600;
    const targetHeight = 900;
    const targetRatio = targetWidth / targetHeight;
    const sourceRatio = image.naturalWidth / image.naturalHeight;
    let cropWidth = image.naturalWidth;
    let cropHeight = cropWidth / targetRatio;
    if (cropHeight > image.naturalHeight) {
      cropHeight = image.naturalHeight;
      cropWidth = cropHeight * targetRatio;
    }
    cropWidth /= zoom;
    cropHeight /= zoom;
    const left = (image.naturalWidth - cropWidth) * (x / 100);
    const top = (image.naturalHeight - cropHeight) * (y / 100);
    const canvas = document.createElement("canvas");
    canvas.width = targetWidth;
    canvas.height = targetHeight;
    const context = canvas.getContext("2d");
    if (!context) return;
    context.drawImage(image, left, top, cropWidth, cropHeight, 0, 0, targetWidth, targetHeight);
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", 0.9),
    );
    if (blob) onConfirm(new File([blob], "event-flyer-cropped.jpg", { type: "image/jpeg" }));
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) onCancel();
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Adjust event flyer</DialogTitle>
          <DialogDescription>Set the crop used for the event banner and card.</DialogDescription>
        </DialogHeader>
        <div className="aspect-video overflow-hidden rounded-lg bg-black">
          <img
            src={source ?? ""}
            alt="Crop preview"
            className="size-full object-cover"
            style={{ objectPosition: `${x}% ${y}%`, transform: `scale(${zoom})` }}
          />
        </div>
        <div className="space-y-3">
          <Label htmlFor="crop-zoom">Zoom</Label>
          <input
            id="crop-zoom"
            type="range"
            min="1"
            max="3"
            step="0.05"
            value={zoom}
            onChange={(event) => onZoom(Number(event.target.value))}
            className="w-full"
          />
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label htmlFor="crop-x">Horizontal position</Label>
              <input
                id="crop-x"
                type="range"
                min="0"
                max="100"
                value={x}
                onChange={(event) => onX(Number(event.target.value))}
                className="w-full"
              />
            </div>
            <div>
              <Label htmlFor="crop-y">Vertical position</Label>
              <input
                id="crop-y"
                type="range"
                min="0"
                max="100"
                value={y}
                onChange={(event) => onY(Number(event.target.value))}
                className="w-full"
              />
            </div>
          </div>
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onCancel}>
            Cancel
          </Button>
          <Button type="button" onClick={crop}>
            Use this crop
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function loadImage(source: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.crossOrigin = "anonymous";
    image.onload = () => resolve(image);
    image.onerror = reject;
    image.src = source;
  });
}

function TierEditor({
  tier,
  index,
  onChange,
  onRemove,
}: {
  tier: Tier;
  index: number;
  onChange: (tier: Tier) => void;
  onRemove: () => void;
}) {
  const update = (field: keyof Tier, value: string) => onChange({ ...tier, [field]: value });
  return (
    <div className="rounded-lg border border-border/70 bg-secondary/30 p-4">
      <div className="mb-3 flex items-center justify-between">
        <p className="text-sm font-medium">Tier {index + 1}</p>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={onRemove}
          disabled={Number(tier.quantity_sold ?? 0) > 0}
          aria-label="Remove ticket tier"
        >
          <Trash2 />
        </Button>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Input
          aria-label="Tier name"
          placeholder="Early bird"
          value={tier.name}
          onChange={(e) => update("name", e.target.value)}
        />
        <Input
          aria-label="Price"
          type="number"
          min="0"
          step="0.01"
          placeholder="Price (GHS)"
          value={tier.price}
          onChange={(e) => update("price", e.target.value)}
        />
        <Input
          aria-label="Quantity"
          type="number"
          min="1"
          placeholder="Quantity"
          value={tier.quantity}
          onChange={(e) => update("quantity", e.target.value)}
        />
        <select
          aria-label="Admissions per ticket"
          value={tier.admits_per_ticket}
          onChange={(e) => update("admits_per_ticket", e.target.value)}
          className="h-9 rounded-md border border-input bg-background px-3 text-sm"
        >
          <option value="1">Single ticket</option>
          <option value="2">Double ticket</option>
        </select>
      </div>
      {Number(tier.quantity_sold ?? 0) > 0 && (
        <p className="mt-2 text-xs text-muted-foreground">
          This tier has sold tickets and cannot be removed.
        </p>
      )}
    </div>
  );
}

function slugify(value: string) {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}
async function getUniqueEventSlug(orgId: string, value: string, eventId?: string) {
  const baseSlug = slugify(value);
  const { data, error } = await supabase
    .from("events")
    .select("id, slug")
    .eq("organization_id", orgId);
  if (error) throw error;
  const existingSlugs = new Set(
    (data ?? []).filter((event) => event.id !== eventId).map((event) => event.slug),
  );
  if (!existingSlugs.has(baseSlug)) return baseSlug;
  let suffix = 2;
  while (existingSlugs.has(`${baseSlug}-${suffix}`)) suffix += 1;
  return `${baseSlug}-${suffix}`;
}
function getEventSaveErrorMessage(error: unknown) {
  if (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "23505" &&
    "message" in error &&
    typeof error.message === "string" &&
    error.message.includes("events_organization_id_slug_key")
  ) {
    return "An event with this name already exists. Please try again or use a slightly different name.";
  }
  return error instanceof Error ? error.message : "The event could not be saved.";
}
function toLocalInput(value: string | null | undefined) {
  if (!value) return "";
  const date = new Date(value);
  const localDate = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return localDate.toISOString().slice(0, 16);
}
function freeTier(quantity: string, existing?: Tier): Tier {
  return {
    ...(existing?.id ? { id: existing.id } : {}),
    quantity_sold: existing?.quantity_sold ?? 0,
    name: "General Admission",
    price: "0",
    quantity,
    admits_per_ticket: "1",
  };
}
function suggestDescription(
  title: string,
  venue: string,
  startsAt: string,
  freeEvent: boolean,
  tiers: Tier[],
) {
  const name = title.trim() || "our event";
  const location = venue.trim() || "a venue to be announced";
  const date = startsAt
    ? new Date(startsAt).toLocaleString(undefined, { dateStyle: "long", timeStyle: "short" })
    : "a date to be announced";
  const tierNames = tiers.map((tier) => tier.name.trim()).filter(Boolean);
  const ticketDetails = freeEvent
    ? "Admission is free, so you can join us without purchasing a ticket."
    : tierNames.length
      ? `Ticket options include ${tierNames.join(", ")}.`
      : "Ticket options and pricing will be available when the event is ready.";
  const attendance = freeEvent ? "free to attend" : "ticketed";
  return `Mark your calendar for ${name}, a ${attendance} event happening on ${date} at ${location}. Whether you are joining on your own or bringing friends, this is a chance to come together, take part, and enjoy the occasion. ${ticketDetails} Make your plans now, invite the people you would like to share it with, and get ready for an engaging experience. We look forward to welcoming you to ${name}.`;
}
