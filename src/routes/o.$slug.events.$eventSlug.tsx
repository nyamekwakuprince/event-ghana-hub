import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { queryOptions, useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarDays, LoaderCircle, MapPin } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { publicOrgQueryOptions, usePublicOrg } from "@/lib/org";
import { isEventPast } from "@/lib/event-schedule";
import type { TicketPdfData } from "@/lib/ticket-pdf";
import { ShareButton, usePublicMetadata, WhatsAppButton } from "./o.$slug";

export const Route = createFileRoute("/o/$slug/events/$eventSlug")({
  loader: async ({ context, params }) => {
    const organization = await context.queryClient.ensureQueryData(
      publicOrgQueryOptions(params.slug),
    );
    if (!organization) return { organization: null, event: null, tiers: [], photos: [] };

    const event = await context.queryClient.ensureQueryData(
      publicEventQueryOptions(organization.id, params.eventSlug),
    );
    if (!event) return { organization, event: null, tiers: [], photos: [] };

    const [tiers, photos] = await Promise.all([
      context.queryClient.ensureQueryData(publicEventTiersQueryOptions(event.id)),
      context.queryClient.ensureQueryData(
        publicEventPhotosQueryOptions(organization.id, event.id),
      ),
    ]);
    return { organization, event, tiers, photos };
  },
  component: PublicEventDetail,
});

type PublicTier = {
  id: string;
  name: string;
  price: number;
  quantity: number;
  capacity: number | null;
  quantity_sold: number;
  admits_per_ticket: number;
};

const platformFeePercent = 7;

function publicEventQueryOptions(organizationId: string, eventSlug: string) {
  return queryOptions({
    queryKey: ["public-event", organizationId, eventSlug],
    staleTime: 30_000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("events")
        .select(
          "id, title, slug, description, image_url, image_crop_url, venue, starts_at, ends_at, sale_cutoff_at",
        )
        .eq("organization_id", organizationId)
        .eq("slug", eventSlug)
        .eq("status", "published")
        .is("deleted_at", null)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });
}

function publicEventTiersQueryOptions(eventId: string) {
  return queryOptions({
    queryKey: ["public-event-tiers", eventId],
    staleTime: 30_000,
    queryFn: async (): Promise<PublicTier[]> => {
      const { data, error } = await supabase
        .from("ticket_tiers")
        .select("id, name, price, quantity, capacity, quantity_sold, admits_per_ticket")
        .eq("event_id", eventId)
        .order("created_at");
      if (error) throw error;
      return (data ?? []) as PublicTier[];
    },
  });
}

function publicEventPhotosQueryOptions(organizationId: string, eventId: string) {
  return queryOptions({
    queryKey: ["public-event-photos", organizationId, eventId],
    staleTime: 30_000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("gallery_photos")
        .select("id, image_url, caption, created_at")
        .eq("organization_id", organizationId)
        .eq("event_id", eventId)
        .is("deleted_at", null)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
  });
}

function PublicEventDetail() {
  const navigate = useNavigate();
  const { slug, eventSlug } = Route.useParams();
  const loaderData = Route.useLoaderData();
  const queryClient = useQueryClient();
  if (loaderData.organization) {
    queryClient.setQueryData(
      publicOrgQueryOptions(slug).queryKey,
      loaderData.organization,
    );
    if (loaderData.event) {
      queryClient.setQueryData(
        publicEventQueryOptions(loaderData.organization.id, eventSlug).queryKey,
        loaderData.event,
      );
      queryClient.setQueryData(
        publicEventTiersQueryOptions(loaderData.event.id).queryKey,
        loaderData.tiers,
      );
      queryClient.setQueryData(
        publicEventPhotosQueryOptions(loaderData.organization.id, loaderData.event.id).queryKey,
        loaderData.photos,
      );
    }
  }
  const organization = usePublicOrg(slug);
  const event = useQuery({
    ...publicEventQueryOptions(organization.data?.id ?? "", eventSlug),
    enabled: !!organization.data?.id,
  });
  const tiers = useQuery({
    ...publicEventTiersQueryOptions(event.data?.id ?? ""),
    enabled: !!event.data?.id,
  });
  const photos = useQuery({
    ...publicEventPhotosQueryOptions(organization.data?.id ?? "", event.data?.id ?? ""),
    enabled: !!organization.data?.id && !!event.data?.id,
  });
  const [selectedTierId, setSelectedTierId] = useState<string | null>(null);
  const [buyerName, setBuyerName] = useState("");
  const [buyerEmail, setBuyerEmail] = useState("");
  const [buyerPhone, setBuyerPhone] = useState("");
  const [quantity, setQuantity] = useState(1);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [reviewing, setReviewing] = useState(false);
  const [paymentTicketCode, setPaymentTicketCode] = useState<string | null>(null);
  const paidFormRef = useRef<HTMLFormElement>(null);

  function handleReviewOpenChange(open: boolean) {
    setReviewing(open);
    if (!open) {
      requestAnimationFrame(() => {
        paidFormRef.current?.querySelector<HTMLInputElement>("#paid-name")?.focus();
      });
    }
  }

  useEffect(() => {
    if (!tiers.data || tiers.data.length === 0) return;
    const firstTier = tiers.data[0];
    if (!firstTier) return;
    if (!selectedTierId || !tiers.data.some((tier) => tier.id === selectedTierId)) {
      setSelectedTierId(firstTier.id);
    }
  }, [selectedTierId, tiers.data]);

  usePublicMetadata(
    event.data?.title ?? "Event",
    event.data?.image_crop_url || event.data?.image_url || null,
  );
  const free = tiers.data?.length === 1 && Number(tiers.data[0]?.price) === 0;
  const selectedTier = useMemo(
    () => tiers.data?.find((tier) => tier.id === selectedTierId) ?? tiers.data?.[0] ?? null,
    [selectedTierId, tiers.data],
  );
  const remaining = selectedTier ? getRemaining(selectedTier) : null;
  const subtotal = Number(selectedTier?.price ?? 0) * (Number(quantity) || 1);
  const fee = free || !selectedTier ? 0 : subtotal * (platformFeePercent / 100);
  const total = subtotal + fee;

  async function onRegister(eventForm: React.FormEvent<HTMLFormElement>) {
    eventForm.preventDefault();
    if (!event.data || !selectedTier) {
      setError("Select a valid ticket tier before registering.");
      return;
    }
    const cleanName = buyerName.trim();
    const cleanEmail = buyerEmail.trim();
    const cleanPhone = buyerPhone.trim();
    const safeQuantity = Math.max(1, Number(quantity) || 1);
    if (!cleanName || !cleanEmail) {
      setError("Please add your name and email.");
      return;
    }
    if (!cleanPhone) {
      setError("Please add your phone number.");
      return;
    }
    if (remaining !== null && safeQuantity > remaining) {
      setError("The selected quantity exceeds the remaining capacity for this tier.");
      return;
    }
    setError(null);
    if (Number(selectedTier.price) > 0) {
      setReviewing(true);
      return;
    }

    setSubmitting(true);
    try {
      const ticketCode = await createRegistrationTicket();
      await navigate({ to: "/tickets/$ticketCode", params: { ticketCode } });
    } catch (submitError) {
      setError((submitError as Error).message || "Unable to complete registration right now.");
    } finally {
      setSubmitting(false);
    }
  }

  async function createRegistrationTicket() {
    if (!event.data || !selectedTier) throw new Error("Select a valid ticket tier.");
    const { data, error: rpcError } = await supabase.rpc("register_for_event", {
      p_event_id: event.data.id,
      p_ticket_tier_id: selectedTier.id,
      p_buyer_name: buyerName.trim(),
      p_buyer_email: buyerEmail.trim(),
      p_buyer_phone: buyerPhone.trim(),
      p_quantity: Math.max(1, Number(quantity) || 1),
      p_payment_status: Number(selectedTier.price) <= 0 ? "free" : "pending",
    });
    if (rpcError) throw rpcError;
    const ticket = Array.isArray(data) ? data[0] : data;
    if (!ticket?.ticket_code)
      throw new Error("Registration succeeded but no ticket code was returned.");
    const confirmationTicket: TicketPdfData = {
      eventTitle: event.data.title,
      venue: event.data.venue,
      startsAt: event.data.starts_at,
      buyerName: buyerName.trim(),
      buyerEmail: buyerEmail.trim(),
      buyerPhone: buyerPhone.trim(),
      ticketTierName: selectedTier.name,
      quantity: Math.max(1, Number(quantity) || 1),
      status: "valid",
      paymentStatus: Number(selectedTier.price) <= 0 ? "free" : "pending",
      ticketCode: ticket.ticket_code,
    };
    sessionStorage.setItem("eventhub_last_ticket", JSON.stringify(confirmationTicket));
    return ticket.ticket_code;
  }

  async function onProceedToPayment() {
    if (!event.data || !selectedTier) return;
    setSubmitting(true);
    setError(null);
    try {
      const ticketCode = paymentTicketCode ?? (await createRegistrationTicket());
      if (!paymentTicketCode) setPaymentTicketCode(ticketCode);
      const { data, error: paymentError } = await supabase.functions.invoke<{
        authorizationUrl: string;
      }>("initialize-payment", { body: { ticketCode } });
      if (paymentError) throw paymentError;
      if (!data?.authorizationUrl) throw new Error("Paystack did not return a checkout link.");
      window.location.assign(data.authorizationUrl);
    } catch (submitError) {
      setError((submitError as Error).message || "Unable to start payment right now.");
    } finally {
      setSubmitting(false);
    }
  }

  if (event.isLoading || !organization.data) return null;
  if (!event.data)
    return (
      <div className="mx-auto max-w-3xl px-4 py-16 text-center">
        <h1 className="font-display text-3xl font-semibold text-primary">Event not found</h1>
        <p className="mt-2 text-muted-foreground">
          This event may have ended or is no longer available.
        </p>
      </div>
    );
  const eventHasEnded = isEventPast(event.data.sale_cutoff_at);

  return (
    <article className="mx-auto max-w-4xl px-5 py-8 sm:py-12">
      <img
        src={event.data.image_crop_url || event.data.image_url || ""}
        alt=""
        className="org-event-detail-image max-h-[28rem] w-full rounded-xl object-cover"
      />
      <div className="mt-7">
        <div className="flex flex-wrap gap-2">
          <ShareButton />
          <WhatsAppButton />
        </div>
        <h1 className="mt-5 font-display text-4xl font-semibold text-primary">
          {event.data.title}
        </h1>
        <div className="mt-4 grid gap-2 text-sm text-muted-foreground sm:grid-cols-2">
          <span>
            <CalendarDays className="mr-2 inline size-4 text-accent" />
            {new Date(event.data.starts_at).toLocaleString()}
          </span>
          <span>
            <MapPin className="mr-2 inline size-4 text-accent" />
            {event.data.venue || "Venue TBC"}
          </span>
        </div>
        <p className="mt-6 whitespace-pre-wrap text-base leading-7">{event.data.description}</p>

        {eventHasEnded ? (
          <section className="mt-8" aria-labelledby="event-photos-heading">
            <div className="mb-4 flex items-center justify-between gap-3">
              <h2
                id="event-photos-heading"
                className="font-display text-xl font-semibold text-primary"
              >
                Event photos
              </h2>
              <span className="text-sm text-muted-foreground">{photos.data?.length ?? 0}</span>
            </div>
            {photos.isLoading ? (
              <p className="text-sm text-muted-foreground">Loading photos...</p>
            ) : photos.data?.length ? (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
                {photos.data.map((photo) => (
                  <figure
                    key={photo.id}
                    className="overflow-hidden rounded-xl border border-border/60 bg-card"
                  >
                    <img
                      src={photo.image_url}
                      alt={photo.caption || "Event photo"}
                      loading="lazy"
                      decoding="async"
                      className="aspect-square w-full object-cover"
                    />
                    {photo.caption && (
                      <figcaption className="p-3 text-xs text-muted-foreground">
                        {photo.caption}
                      </figcaption>
                    )}
                  </figure>
                ))}
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">
                No photos have been shared for this event yet.
              </p>
            )}
          </section>
        ) : (
          <section className="mt-8 rounded-xl border border-border/60 bg-secondary/40 p-5">
            <h2 className="font-display text-xl font-semibold text-primary">Tickets</h2>

            {free ? (
              <div className="mt-4 space-y-4">
                <p className="text-2xl font-semibold text-accent">Free</p>
                <form className="space-y-4" onSubmit={onRegister}>
                  <div className="grid gap-4 md:grid-cols-2">
                    <div className="space-y-2">
                      <Label htmlFor="buyer-name">Full name</Label>
                      <Input
                        id="buyer-name"
                        value={buyerName}
                        onChange={(e) => setBuyerName(e.target.value)}
                        placeholder="Ada Mensah"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="buyer-email">Email</Label>
                      <Input
                        id="buyer-email"
                        type="email"
                        value={buyerEmail}
                        onChange={(e) => setBuyerEmail(e.target.value)}
                        placeholder="you@example.com"
                      />
                    </div>
                    <div className="space-y-2 md:col-span-2">
                      <Label htmlFor="buyer-phone">Phone</Label>
                      <Input
                        id="buyer-phone"
                        value={buyerPhone}
                        onChange={(e) => setBuyerPhone(e.target.value)}
                        placeholder="+233 20 000 0000"
                        required
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="ticket-quantity">Quantity</Label>
                      <Input
                        id="ticket-quantity"
                        type="number"
                        min={1}
                        value={quantity}
                        onChange={(e) => setQuantity(Math.max(1, Number(e.target.value) || 1))}
                      />
                    </div>
                  </div>
                  {remaining !== null && (
                    <p className="text-sm text-muted-foreground">
                      {remaining === 0
                        ? "Sold out"
                        : `${remaining} ticket${remaining === 1 ? "" : "s"} remaining`}
                    </p>
                  )}
                  {error && <p className="text-sm text-destructive">{error}</p>}
                  <Button
                    type="submit"
                    disabled={
                      submitting || remaining === 0 || (remaining !== null && quantity > remaining)
                    }
                    className="w-full md:w-auto"
                  >
                    {submitting ? "Registering..." : "Get free tickets"}
                  </Button>
                </form>
              </div>
            ) : (
              <div className="mt-4 space-y-5">
                {tiers.data?.length ? (
                  <div className="space-y-3">
                    {tiers.data.map((tier) => {
                      const remainingCount = getRemaining(tier);
                      const soldOut = remainingCount === 0;
                      return (
                        <button
                          key={tier.id}
                          type="button"
                          onClick={() => !soldOut && setSelectedTierId(tier.id)}
                          className={`flex w-full items-center justify-between gap-3 rounded-lg border p-4 text-left transition ${
                            selectedTierId === tier.id
                              ? "border-primary bg-background"
                              : "border-border bg-background/80"
                          } ${soldOut ? "cursor-not-allowed opacity-60" : "cursor-pointer"}`}
                          disabled={soldOut}
                        >
                          <div>
                            <div className="font-medium">{tier.name}</div>
                            <div className="text-xs text-muted-foreground">
                              {soldOut
                                ? "Sold out"
                                : remainingCount !== null
                                  ? `${remainingCount} left`
                                  : "Limited availability"}
                              {tier.admits_per_ticket > 1
                                ? ` · ${tier.admits_per_ticket} admits per ticket`
                                : ""}
                            </div>
                          </div>
                          <div className="text-right">
                            <div className="font-semibold text-primary">
                              GHS {Number(tier.price).toFixed(2)}
                            </div>
                            <div className="text-xs text-muted-foreground">
                              {tier.admits_per_ticket > 1 ? "Bundle" : "Per ticket"}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <p className="text-sm text-muted-foreground">
                    Ticket tiers will appear here soon.
                  </p>
                )}

                {selectedTier && (
                  <form
                    ref={paidFormRef}
                    className="space-y-4 rounded-lg bg-background p-4"
                    onSubmit={onRegister}
                  >
                    <div className="grid gap-4 md:grid-cols-2">
                      <div className="space-y-2">
                        <Label htmlFor="paid-name">Full name</Label>
                        <Input
                          id="paid-name"
                          value={buyerName}
                          onChange={(e) => setBuyerName(e.target.value)}
                          placeholder="Ada Mensah"
                        />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="paid-email">Email</Label>
                        <Input
                          id="paid-email"
                          type="email"
                          value={buyerEmail}
                          onChange={(e) => setBuyerEmail(e.target.value)}
                          placeholder="you@example.com"
                        />
                      </div>
                      <div className="space-y-2 md:col-span-2">
                        <Label htmlFor="paid-phone">Phone</Label>
                        <Input
                          id="paid-phone"
                          value={buyerPhone}
                          onChange={(e) => setBuyerPhone(e.target.value)}
                          placeholder="+233 20 000 0000"
                          required
                        />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="paid-quantity">Quantity</Label>
                        <Input
                          id="paid-quantity"
                          type="number"
                          min={1}
                          value={quantity}
                          onChange={(e) => setQuantity(Math.max(1, Number(e.target.value) || 1))}
                        />
                      </div>
                    </div>

                    <div className="rounded-md border border-border bg-secondary/30 p-3 text-sm">
                      <div className="flex items-center justify-between gap-3">
                        <span>Subtotal</span>
                        <span>GHS {subtotal.toFixed(2)}</span>
                      </div>
                      <div className="mt-2 flex items-center justify-between gap-3">
                        <span>Platform fee (7%)</span>
                        <span>GHS {fee.toFixed(2)}</span>
                      </div>
                      <div className="mt-3 flex items-center justify-between gap-3 border-t border-border pt-3 text-base font-semibold">
                        <span>Total</span>
                        <span>GHS {total.toFixed(2)}</span>
                      </div>
                    </div>

                    {error && <p className="text-sm text-destructive">{error}</p>}
                    <Button
                      type="submit"
                      disabled={submitting || getRemaining(selectedTier) === 0}
                      className="w-full md:w-auto"
                    >
                      {submitting
                        ? "Registering..."
                        : Number(selectedTier.price) <= 0
                          ? "Get free tickets"
                          : "Review order"}
                    </Button>
                  </form>
                )}
              </div>
            )}
          </section>
        )}
      </div>
      <Dialog open={reviewing} onOpenChange={handleReviewOpenChange}>
        <DialogContent className="max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Review your registration</DialogTitle>
            <DialogDescription>
              Confirm your ticket details before continuing to payment.
            </DialogDescription>
          </DialogHeader>
          <dl className="grid gap-3 rounded-lg border border-border bg-background p-4 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-muted-foreground">Name</dt>
              <dd className="font-medium">{buyerName}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Email</dt>
              <dd className="font-medium">{buyerEmail}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Phone</dt>
              <dd className="font-medium">{buyerPhone}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Ticket tier</dt>
              <dd className="font-medium">{selectedTier?.name}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Quantity</dt>
              <dd className="font-medium">{quantity}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Subtotal</dt>
              <dd className="font-medium">GHS {subtotal.toFixed(2)}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Platform fee (7%)</dt>
              <dd className="font-medium">GHS {fee.toFixed(2)}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Total</dt>
              <dd className="font-semibold text-primary">GHS {total.toFixed(2)}</dd>
            </div>
          </dl>
          {error && (
            <p className="text-sm text-destructive" role="alert">
              {error}
            </p>
          )}
          {paymentTicketCode && (
            <p className="text-xs text-muted-foreground">
              Your ticket has been reserved. Retry payment to continue with this registration.
            </p>
          )}
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={submitting || !!paymentTicketCode}
              onClick={() => {
                setError(null);
                handleReviewOpenChange(false);
              }}
            >
              Edit
            </Button>
            <Button
              type="button"
              disabled={submitting}
              onClick={() => void onProceedToPayment()}
            >
              {submitting ? (
                <>
                  <LoaderCircle className="animate-spin" aria-hidden="true" />
                  Preparing payment...
                </>
              ) : paymentTicketCode ? (
                "Retry payment"
              ) : (
                "Proceed to payment"
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </article>
  );
}

function getRemaining(tier: PublicTier | null | undefined) {
  if (!tier) return null;
  const limit = tier.capacity ?? tier.quantity;
  if (limit === null || Number.isNaN(limit)) return null;
  return Math.max(limit - Number(tier.quantity_sold || 0), 0);
}
