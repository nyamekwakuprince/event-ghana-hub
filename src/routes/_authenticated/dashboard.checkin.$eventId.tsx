import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  Camera,
  CameraOff,
  CheckCircle2,
  Loader2,
  Search,
  XCircle,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";
import { useMyOrg } from "@/lib/org";
import { DashboardContent, DashboardHeader } from "./dashboard";

export const Route = createFileRoute(
  "/_authenticated/dashboard/checkin/$eventId",
)({
  head: () => ({ meta: [{ title: "Check-in — Dashboard" }] }),
  component: CheckinEventPage,
});

/* ──────────────────────────────────────────────────────────────────── */
/* Types                                                                */
/* ──────────────────────────────────────────────────────────────────── */

type LookupResult = {
  ticket_code: string;
  buyer_name: string;
  buyer_phone: string | null;
  tier_name: string;
  admits_per_ticket: number;
  check_in_count: number;
  status: string;
  payment_status: string;
};

type PanelState =
  | { kind: "idle" }
  | { kind: "loading" }
  | { kind: "not-found" }
  | { kind: "rejected"; reason: string }
  | { kind: "full"; data: LookupResult }
  | { kind: "ready"; data: LookupResult }
  | { kind: "confirmed"; data: LookupResult; newCount: number };

/* ──────────────────────────────────────────────────────────────────── */
/* Lightweight confetti                                                 */
/* ──────────────────────────────────────────────────────────────────── */

function fireConfetti(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  canvas.width = canvas.offsetWidth;
  canvas.height = canvas.offsetHeight;

  const pieces = Array.from({ length: 90 }, () => ({
    x: Math.random() * canvas.width,
    y: -10 - Math.random() * 60,
    vx: (Math.random() - 0.5) * 4,
    vy: 2 + Math.random() * 3,
    angle: Math.random() * 360,
    spin: (Math.random() - 0.5) * 6,
    w: 8 + Math.random() * 6,
    h: 4 + Math.random() * 4,
    color: (["#f59e0b", "#10b981", "#3b82f6", "#a855f7", "#ef4444", "#ec4899"][
      Math.floor(Math.random() * 6)
    ] ?? "#f59e0b"),
    alpha: 1,
  }));

  let frame = 0;
  function step() {
    ctx!.clearRect(0, 0, canvas.width, canvas.height);
    for (const p of pieces) {
      p.x += p.vx;
      p.y += p.vy;
      p.vy += 0.07;
      p.angle += p.spin;
      if (frame > 50) p.alpha -= 0.018;
      ctx!.save();
      ctx!.globalAlpha = Math.max(0, p.alpha);
      ctx!.translate(p.x, p.y);
      ctx!.rotate((p.angle * Math.PI) / 180);
      ctx!.fillStyle = p.color;
      ctx!.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
      ctx!.restore();
    }
    frame++;
    if (frame < 120) requestAnimationFrame(step);
    else ctx!.clearRect(0, 0, canvas.width, canvas.height);
  }
  requestAnimationFrame(step);
}

/* ──────────────────────────────────────────────────────────────────── */
/* QR Scanner component                                                 */
/* ──────────────────────────────────────────────────────────────────── */

type QrScannerProps = {
  onDecode: (text: string) => void;
  onError: (msg: string) => void;
  active: boolean;
};

function QrScanner({ onDecode, onError, active }: QrScannerProps) {
  const containerId = "checkin-qr-region";
  const scannerRef = useRef<InstanceType<
    typeof import("html5-qrcode").Html5Qrcode
  > | null>(null);
  const runningRef = useRef(false);

  useEffect(() => {
    if (!active) {
      if (scannerRef.current && runningRef.current) {
        void scannerRef.current.stop().catch(() => {});
        runningRef.current = false;
      }
      return;
    }

    let cancelled = false;
    async function start() {
      try {
        const { Html5Qrcode } = await import("html5-qrcode");
        if (cancelled) return;
        const scanner = new Html5Qrcode(containerId);
        scannerRef.current = scanner;
        await scanner.start(
          { facingMode: "environment" },
          { fps: 10, qrbox: { width: 240, height: 240 } },
          (decoded) => {
            if (!runningRef.current) return;
            void scanner.stop().catch(() => {});
            runningRef.current = false;
            onDecode(decoded);
          },
          () => {
            /* ignore per-frame decode errors */
          },
        );
        runningRef.current = true;
      } catch (err) {
        if (cancelled) return;
        const msg = err instanceof Error ? err.message : String(err);
        if (
          msg.toLowerCase().includes("permission") ||
          msg.toLowerCase().includes("denied")
        ) {
          onError(
            "Camera permission denied. Please allow camera access in your browser settings, or use manual code entry below.",
          );
        } else {
          onError(`Could not start camera: ${msg}`);
        }
      }
    }

    void start();
    return () => {
      cancelled = true;
      if (scannerRef.current && runningRef.current) {
        void scannerRef.current.stop().catch(() => {});
        runningRef.current = false;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active]);

  return (
    <div
      id={containerId}
      className="overflow-hidden rounded-xl border border-border bg-black"
      style={{ minHeight: 280 }}
    />
  );
}

/* ──────────────────────────────────────────────────────────────────── */
/* Main page                                                            */
/* ──────────────────────────────────────────────────────────────────── */

function CheckinEventPage() {
  const { eventId } = Route.useParams();
  const { org, loading: orgLoading } = useMyOrg();

  const [code, setCode] = useState("");
  const [scanning, setScanning] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [panel, setPanel] = useState<PanelState>({ kind: "idle" });
  const confettiRef = useRef<HTMLCanvasElement>(null);

  /* ── Event data ── */
  const event = useQuery({
    queryKey: ["checkin-event-detail", eventId],
    enabled: !!org?.id,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("events")
        .select("id, title, starts_at, ends_at, status, deleted_at")
        .eq("id", eventId)
        .eq("organization_id", org!.id)
        .is("deleted_at", null)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });

  const eventEnded = event.data
    ? new Date(event.data.ends_at) < new Date()
    : false;

  /* ── Stop camera if event has ended ── */
  useEffect(() => {
    if (eventEnded) setScanning(false);
  }, [eventEnded]);

  /* ── Lookup ── */
  const lookup = useCallback(
    async (rawCode: string) => {
      const normalized = rawCode.trim().toUpperCase();
      if (!normalized) return;
      setCode(normalized);
      setPanel({ kind: "loading" });

      try {
        // Join tickets with ticket_tiers to get check_in_count + admits_per_ticket
        const { data, error } = await supabase
          .from("tickets")
          .select(
            `ticket_code, buyer_name, buyer_phone, status, payment_status,
             ticket_tiers!ticket_tier_id(name, admits_per_ticket)`,
          )
          .eq("event_id", eventId)
          .eq("ticket_code", normalized)
          .maybeSingle();

        if (error) throw error;

        if (!data) {
          setPanel({ kind: "not-found" });
          return;
        }

        // Fetch check_in_count separately (column may not be in generated types)
        const { data: countRow, error: countErr } = await (supabase as any)
          .from("tickets")
          .select("check_in_count")
          .eq("ticket_code", normalized)
          .eq("event_id", eventId)
          .maybeSingle();

        if (countErr) throw countErr;

        const tier = Array.isArray(data.ticket_tiers)
          ? data.ticket_tiers[0]
          : data.ticket_tiers;

        if (!tier) throw new Error("Ticket tier not found");

        // Validate status / payment
        if (data.status === "cancelled") {
          setPanel({
            kind: "rejected",
            reason: "This ticket has been cancelled.",
          });
          return;
        }
        if (
          data.payment_status === "pending"
        ) {
          setPanel({
            kind: "rejected",
            reason:
              "This ticket has not been paid for yet and cannot be checked in.",
          });
          return;
        }

        const result: LookupResult = {
          ticket_code: data.ticket_code,
          buyer_name: data.buyer_name,
          buyer_phone: data.buyer_phone,
          tier_name: tier.name,
          admits_per_ticket: Number(tier.admits_per_ticket),
          check_in_count: Number(countRow?.check_in_count ?? 0),
          status: data.status,
          payment_status: data.payment_status,
        };

        if (result.check_in_count >= result.admits_per_ticket) {
          setPanel({ kind: "full", data: result });
        } else {
          setPanel({ kind: "ready", data: result });
        }
      } catch (err) {
        setPanel({
          kind: "rejected",
          reason: (err instanceof Error ? err.message : String(err)),
        });
      }
    },
    [eventId],
  );

  /* ── Confirm check-in ── */
  const confirmMutation = useMutation({
    mutationFn: async (ticketCode: string) => {
      // Call the SECURITY DEFINER function added to the DB
      const { data, error } = await (supabase as any).rpc("check_in_ticket", {
        p_ticket_code: ticketCode,
        p_event_id: eventId,
      });
      if (error) throw error;
      return data as {
        success: boolean;
        check_in_count: number;
        admits_per_ticket: number;
        message?: string;
      };
    },
    onSuccess: (result, ticketCode) => {
      if (!result.success) {
        setPanel({
          kind: "rejected",
          reason: result.message ?? "Check-in failed — please try again.",
        });
        return;
      }

      const prevData =
        panel.kind === "ready" || panel.kind === "confirmed"
          ? panel.data
          : null;
      if (!prevData) return;

      const updated: LookupResult = {
        ...prevData,
        check_in_count: result.check_in_count,
        admits_per_ticket: result.admits_per_ticket,
      };

      // Fire confetti
      if (confettiRef.current) fireConfetti(confettiRef.current);

      const remaining = result.admits_per_ticket - result.check_in_count;

      if (remaining > 0) {
        // Partial — keep confirm button visible for remaining admits
        setPanel({ kind: "confirmed", data: updated, newCount: result.check_in_count });
      } else {
        // Fully used
        setPanel({ kind: "confirmed", data: updated, newCount: result.check_in_count });
        // Clear input after a beat so staff sees success state
        setTimeout(() => setCode(""), 2500);
      }
    },
    onError: (err: Error) => {
      setPanel({ kind: "rejected", reason: err.message });
    },
  });

  /* ── Scan QR toggle ── */
  function toggleScan() {
    setCameraError(null);
    setScanning((prev) => !prev);
  }

  /* ── QR decode handler ── */
  function handleDecode(decoded: string) {
    setScanning(false);
    void lookup(decoded);
  }

  /* ── Manual submit ── */
  function handleManualSubmit(e: React.FormEvent) {
    e.preventDefault();
    void lookup(code);
  }

  /* ── Confirm button handler ── */
  function handleConfirm() {
    const ticketCode =
      panel.kind === "ready" || panel.kind === "confirmed"
        ? panel.data.ticket_code
        : null;
    if (!ticketCode) return;
    confirmMutation.mutate(ticketCode);
  }

  if (orgLoading || !org) {
    return (
      <DashboardContent>
        <p className="text-sm text-muted-foreground">Loading…</p>
      </DashboardContent>
    );
  }

  if (event.isLoading) {
    return (
      <DashboardContent>
        <p className="text-sm text-muted-foreground">Loading event…</p>
      </DashboardContent>
    );
  }

  if (!event.data) {
    return (
      <DashboardContent>
        <p className="text-sm text-muted-foreground">Event not found.</p>
        <Button asChild variant="outline" className="mt-4">
          <Link to="/dashboard/checkin">
            <ArrowLeft className="size-4" /> Back to check-in
          </Link>
        </Button>
      </DashboardContent>
    );
  }

  const ev = event.data;

  return (
    <>
      <DashboardHeader eyebrow="Check-in" title={ev.title}>
        <Button asChild variant="outline" size="sm">
          <Link to="/dashboard/checkin">
            <ArrowLeft className="size-4" />
            All events
          </Link>
        </Button>
      </DashboardHeader>

      <DashboardContent>
        {/* Event meta */}
        <p className="mb-6 text-sm text-muted-foreground">
          {new Date(ev.starts_at).toLocaleString(undefined, {
            weekday: "long",
            month: "long",
            day: "numeric",
            year: "numeric",
            hour: "2-digit",
            minute: "2-digit",
          })}
        </p>

        {eventEnded ? (
          /* ── Closed state ── */
          <div className="flex min-h-64 flex-col items-center justify-center rounded-2xl border border-dashed border-border bg-card/40 p-8 text-center">
            <CameraOff className="size-10 text-muted-foreground/40" />
            <p className="mt-4 font-display text-lg font-semibold text-foreground">
              Check-in is closed
            </p>
            <p className="mt-2 text-sm text-muted-foreground">
              Check-in is closed because this event has passed.
            </p>
          </div>
        ) : (
          /* ── Check-in panel ── */
          <div className="mx-auto max-w-xl space-y-6">
            {/* Confetti canvas (absolutely positioned) */}
            <div className="relative">
              <canvas
                ref={confettiRef}
                className="pointer-events-none absolute inset-0 z-10 size-full"
              />

              {/* Input row */}
              <form onSubmit={handleManualSubmit} className="flex gap-2">
                <Input
                  id="checkin-code-input"
                  value={code}
                  onChange={(e) => setCode(e.target.value.toUpperCase())}
                  placeholder="Enter or scan code"
                  autoComplete="off"
                  className="font-mono uppercase tracking-widest"
                />
                <Button
                  id="checkin-lookup-btn"
                  type="submit"
                  disabled={!code.trim() || panel.kind === "loading"}
                >
                  {panel.kind === "loading" ? (
                    <Loader2 className="size-4 animate-spin" />
                  ) : (
                    <Search className="size-4" />
                  )}
                  Look up
                </Button>
                <Button
                  id="checkin-scan-btn"
                  type="button"
                  variant={scanning ? "secondary" : "outline"}
                  onClick={toggleScan}
                >
                  {scanning ? (
                    <>
                      <CameraOff className="size-4" />
                      Stop
                    </>
                  ) : (
                    <>
                      <Camera className="size-4" />
                      Scan QR
                    </>
                  )}
                </Button>
              </form>
            </div>

            {/* Camera view */}
            {scanning && (
              <div className="space-y-2">
                <QrScanner
                  active={scanning}
                  onDecode={handleDecode}
                  onError={(msg) => {
                    setCameraError(msg);
                    setScanning(false);
                  }}
                />
                <p className="text-center text-xs text-muted-foreground">
                  Point the camera at a QR code — it'll be detected automatically.
                </p>
              </div>
            )}

            {/* Camera error */}
            {cameraError && (
              <div className="flex items-start gap-3 rounded-xl border border-destructive/40 bg-destructive/5 p-4 text-sm text-destructive">
                <XCircle className="mt-0.5 size-4 shrink-0" />
                <span>{cameraError}</span>
              </div>
            )}

            {/* ── Result panel ── */}
            {panel.kind === "not-found" && (
              <ResultCard variant="error">
                <XCircle className="size-5 shrink-0" />
                <span>Code not found for this event.</span>
              </ResultCard>
            )}

            {panel.kind === "rejected" && (
              <ResultCard variant="error">
                <XCircle className="size-5 shrink-0" />
                <span>{panel.reason}</span>
              </ResultCard>
            )}

            {panel.kind === "full" && (
              <TicketCard data={panel.data}>
                <div className="mt-3 flex items-center gap-2 rounded-lg border border-amber-400/40 bg-amber-50 p-3 text-sm font-medium text-amber-800 dark:bg-amber-950/30 dark:text-amber-300">
                  <XCircle className="size-4 shrink-0" />
                  {panel.data.admits_per_ticket === 1
                    ? "Already checked in."
                    : `This ticket has already been fully used (${panel.data.check_in_count}/${panel.data.admits_per_ticket} admitted).`}
                </div>
              </TicketCard>
            )}

            {panel.kind === "ready" && (
              <TicketCard data={panel.data}>
                <div className="mt-3 text-sm text-muted-foreground">
                  <AdmitProgress
                    count={panel.data.check_in_count}
                    total={panel.data.admits_per_ticket}
                  />
                </div>
                <Button
                  id="checkin-confirm-btn"
                  className="mt-4 w-full"
                  onClick={handleConfirm}
                  disabled={confirmMutation.isPending}
                >
                  {confirmMutation.isPending ? (
                    <Loader2 className="size-4 animate-spin" />
                  ) : (
                    <CheckCircle2 className="size-4" />
                  )}
                  Confirm check-in
                </Button>
              </TicketCard>
            )}

            {panel.kind === "confirmed" && (() => {
              const { data, newCount } = panel;
              const remaining = data.admits_per_ticket - newCount;
              return (
                <TicketCard data={data}>
                  <div className="mt-3 flex items-center gap-2 rounded-lg border border-emerald-400/40 bg-emerald-50 p-3 text-sm font-semibold text-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-300">
                    <CheckCircle2 className="size-4 shrink-0" />
                    Checked in: {data.buyer_name} ({newCount}/{data.admits_per_ticket} admitted)
                  </div>
                  {remaining > 0 && (
                    <>
                      <p className="mt-2 text-xs text-muted-foreground">
                        {remaining} admit{remaining !== 1 ? "s" : ""} remaining on this ticket.
                      </p>
                      <Button
                        id="checkin-confirm-again-btn"
                        className="mt-3 w-full"
                        onClick={handleConfirm}
                        disabled={confirmMutation.isPending}
                      >
                        {confirmMutation.isPending ? (
                          <Loader2 className="size-4 animate-spin" />
                        ) : (
                          <CheckCircle2 className="size-4" />
                        )}
                        Admit next guest ({newCount + 1}/{data.admits_per_ticket})
                      </Button>
                    </>
                  )}
                </TicketCard>
              );
            })()}
          </div>
        )}
      </DashboardContent>
    </>
  );
}

/* ──────────────────────────────────────────────────────────────────── */
/* Small helpers                                                        */
/* ──────────────────────────────────────────────────────────────────── */

function AdmitProgress({ count, total }: { count: number; total: number }) {
  if (total === 1) return <span>Single-admit ticket</span>;
  return (
    <span>
      {count}/{total} admitted
    </span>
  );
}

function ResultCard({
  variant,
  children,
}: {
  variant: "error" | "success";
  children: React.ReactNode;
}) {
  const cls =
    variant === "error"
      ? "border-destructive/40 bg-destructive/5 text-destructive"
      : "border-emerald-400/40 bg-emerald-50 text-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-300";
  return (
    <div className={`flex items-start gap-3 rounded-xl border p-4 text-sm ${cls}`}>
      {children}
    </div>
  );
}

function TicketCard({
  data,
  children,
}: {
  data: LookupResult;
  children?: React.ReactNode;
}) {
  return (
    <div className="overflow-hidden rounded-xl border border-border bg-card shadow-soft">
      <div className="border-b border-border bg-muted/40 px-5 py-3">
        <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">
          Ticket found
        </p>
        <p className="mt-0.5 font-mono text-sm font-bold tracking-widest text-foreground">
          {data.ticket_code}
        </p>
      </div>
      <div className="px-5 py-4 space-y-1">
        <p className="font-display text-lg font-semibold text-foreground">
          {data.buyer_name}
        </p>
        {data.buyer_phone && (
          <p className="text-sm text-muted-foreground">{data.buyer_phone}</p>
        )}
        <p className="text-sm text-muted-foreground">{data.tier_name}</p>
        {children}
      </div>
    </div>
  );
}
