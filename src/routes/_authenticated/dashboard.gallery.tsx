import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Image,
  ImagePlus,
  RotateCcw,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { useMyOrg } from "@/lib/org";
import { DashboardContent, DashboardHeader } from "./dashboard";
import { isEventPast } from "@/lib/event-schedule";

export const Route = createFileRoute("/_authenticated/dashboard/gallery")({
  component: GalleryPage,
});

type GalleryPhoto = {
  id: string;
  image_url: string;
  caption: string | null;
  event_id: string | null;
  created_at: string;
};
type GalleryGroup = { id: string; title: string; cover: string | null; photos: GalleryPhoto[] };

function GalleryPage() {
  const { org, role, loading } = useMyOrg();
  const queryClient = useQueryClient();
  const fileInput = useRef<HTMLInputElement>(null);
  const [selectedGroup, setSelectedGroup] = useState<string | null>(null);
  const [previewIndex, setPreviewIndex] = useState<number | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<GalleryPhoto | null>(null);
  const [showUpload, setShowUpload] = useState(false);
  const [viewingTrash, setViewingTrash] = useState(false);
  const [files, setFiles] = useState<File[]>([]);
  const [uploadEventId, setUploadEventId] = useState("");
  const canManage = role === "org_owner" || role === "org_member";

  const photos = useQuery({
    queryKey: ["gallery-photos", org?.id],
    enabled: !!org?.id,
    queryFn: async (): Promise<GalleryPhoto[]> => {
      const { data, error } = await supabase
        .from("gallery_photos")
        .select("id, image_url, caption, event_id, created_at")
        .eq("organization_id", org!.id)
        .is("deleted_at", null)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
  });
  const trashPhotos = useQuery({
    queryKey: ["gallery-photos-trash", org?.id],
    enabled: !!org?.id && viewingTrash,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("gallery_photos")
        .select("id, image_url, caption, event_id, created_at")
        .eq("organization_id", org!.id)
        .not("deleted_at", "is", null)
        .order("deleted_at", { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
  });
  const events = useQuery({
    queryKey: ["gallery-events", org?.id],
    enabled: !!org?.id,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("events")
        .select("id, title, image_url, image_crop_url, starts_at, ends_at, sale_cutoff_at")
        .eq("organization_id", org!.id)
        .is("deleted_at", null)
        .order("starts_at", { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
  });
  const galleryEventIds = (events.data ?? []).map((event) => event.id);
  const ticketedEvents = useQuery({
    queryKey: ["gallery-ticketed-events", org?.id, galleryEventIds.join(",")],
    enabled: !!org?.id && events.isSuccess,
    queryFn: async () => {
      if (!galleryEventIds.length) return new Set<string>();
      const { data, error } = await supabase
        .from("ticket_tiers")
        .select("event_id")
        .in("event_id", galleryEventIds);
      if (error) throw error;
      return new Set((data ?? []).map((tier) => tier.event_id));
    },
  });

  const groups = useMemo<GalleryGroup[]>(() => {
    const ticketedIds = ticketedEvents.data ?? new Set<string>();
    const eligibleIds = new Set(
      (events.data ?? [])
        .filter((event) => isEventPast(event.sale_cutoff_at) || ticketedIds.has(event.id))
        .map((event) => event.id),
    );
    const unassignedPhotos = (photos.data ?? []).filter((photo) => photo.event_id === null);
    const grouped = (events.data ?? [])
      .map((event) => {
        const eventPhotos = (photos.data ?? []).filter((photo) => photo.event_id === event.id);
        return {
          id: event.id,
          title: event.title,
          cover: event.image_crop_url || event.image_url || eventPhotos[0]?.image_url || null,
          photos: eventPhotos,
        };
      })
      .filter((group) => eligibleIds.has(group.id) && group.photos.length > 0);
    const unassignedGroup: GalleryGroup[] =
      unassignedPhotos.length > 0
        ? [
            {
              id: "unsorted",
              title: "Unsorted",
              cover: unassignedPhotos[0]?.image_url ?? null,
              photos: unassignedPhotos,
            },
          ]
        : [];
    return [...unassignedGroup, ...grouped];
  }, [events.data, photos.data, ticketedEvents.data]);

  const activeGroup = groups.find((group) => group.id === selectedGroup) ?? null;
  useEffect(() => {
    if (!activeGroup || previewIndex === null) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setPreviewIndex(null);
      if (event.key === "ArrowLeft")
        setPreviewIndex((current) =>
          current === null
            ? null
            : (current - 1 + activeGroup.photos.length) % activeGroup.photos.length,
        );
      if (event.key === "ArrowRight")
        setPreviewIndex((current) =>
          current === null ? null : (current + 1) % activeGroup.photos.length,
        );
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [activeGroup, previewIndex]);

  const upload = useMutation({
    mutationFn: async () => {
      if (!org || files.length === 0) throw new Error("Choose at least one photo");
      for (const file of files) {
        const path = `${org.id}/${crypto.randomUUID()}-${file.name.replace(/[^a-z0-9.\\-_]/gi, "-")}`;
        const { error: uploadError } = await supabase.storage
          .from("gallery-images")
          .upload(path, file, { contentType: file.type });
        if (uploadError) throw uploadError;
        const { error } = await supabase.from("gallery_photos").insert({
          organization_id: org.id,
          event_id: uploadEventId || null,
          image_url: `${import.meta.env["VITE_SUPABASE_URL"]}/storage/v1/object/public/gallery-images/${path}`,
        });
        if (error) throw error;
      }
    },
    onSuccess: () => {
      setFiles([]);
      setUploadEventId("");
      setShowUpload(false);
      if (fileInput.current) fileInput.current.value = "";
      void queryClient.invalidateQueries({ queryKey: ["gallery-photos", org?.id] });
      toast.success("Photos added to gallery");
    },
    onError: (error: Error) => toast.error(error.message),
  });
  const remove = useMutation({
    mutationFn: async (photo: GalleryPhoto) => {
      if (!org) throw new Error("Organization not found");
      const { error } = await supabase
        .from("gallery_photos")
        .update({ deleted_at: new Date().toISOString() })
        .eq("id", photo.id)
        .eq("organization_id", org.id)
        .is("deleted_at", null);
      if (error) throw error;
    },
    onSuccess: () => {
      setConfirmDelete(null);
      setPreviewIndex(null);
      void queryClient.invalidateQueries({ queryKey: ["gallery-photos", org?.id] });
      toast.success("Photo moved to trash");
    },
    onError: (error: Error) => toast.error(error.message),
  });
  const restore = useMutation({
    mutationFn: async (id: string) => {
      if (!org) throw new Error("Organization not found");
      const { error } = await supabase
        .from("gallery_photos")
        .update({ deleted_at: null })
        .eq("id", id)
        .eq("organization_id", org.id)
        .not("deleted_at", "is", null);
      if (error) throw error;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["gallery-photos", org?.id] });
      void queryClient.invalidateQueries({ queryKey: ["gallery-photos-trash", org?.id] });
      toast.success("Photo restored");
    },
    onError: (error: Error) => toast.error(error.message),
  });
  const move = useMutation({
    mutationFn: async ({ photo, eventId }: { photo: GalleryPhoto; eventId: string }) => {
      if (!org) throw new Error("Organization not found");
      const { error } = await supabase
        .from("gallery_photos")
        .update({ event_id: eventId || null })
        .eq("id", photo.id)
        .eq("organization_id", org.id)
        .is("deleted_at", null);
      if (error) throw error;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["gallery-photos", org?.id] });
      toast.success("Photo moved");
    },
    onError: (error: Error) => toast.error(error.message),
  });

  if (loading || !org)
    return (
      <DashboardContent>
        <p className="text-sm text-muted-foreground">Loading gallery...</p>
      </DashboardContent>
    );
  const preview = activeGroup && previewIndex !== null ? activeGroup.photos[previewIndex] : null;
  const openPreview = (index: number) => setPreviewIndex(index);
  const stepPreview = (direction: number) => {
    if (!activeGroup || previewIndex === null || !activeGroup.photos.length) return;
    setPreviewIndex(
      (previewIndex + direction + activeGroup.photos.length) % activeGroup.photos.length,
    );
  };

  return (
    <>
      <DashboardHeader
        eyebrow="Gallery"
        title={viewingTrash ? "Photo trash" : (activeGroup?.title ?? "Photo library")}
      >
        {viewingTrash ? (
          <Button variant="outline" onClick={() => setViewingTrash(false)}>
            <ArrowLeft />
            Photo library
          </Button>
        ) : activeGroup ? (
          <Button
            variant="outline"
            onClick={() => {
              setSelectedGroup(null);
              setPreviewIndex(null);
            }}
          >
            <ArrowLeft />
            All photos
          </Button>
        ) : canManage ? (
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => setViewingTrash(true)}>
              <Trash2 />
              Trash
            </Button>
            <Button onClick={() => setShowUpload(true)}>
              <Upload />
              Upload photos
            </Button>
          </div>
        ) : null}
      </DashboardHeader>
      <DashboardContent>
        {viewingTrash ? (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {trashPhotos.data?.map((photo) => (
              <figure
                key={photo.id}
                className="overflow-hidden rounded-xl border border-border bg-card"
              >
                <img
                  src={photo.image_url}
                  alt={photo.caption || "Deleted gallery photo"}
                  className="aspect-square w-full object-cover"
                />
                <figcaption className="flex items-center justify-between gap-2 p-3">
                  <span className="truncate text-xs text-muted-foreground">
                    {photo.caption || "Gallery photo"}
                  </span>
                  <Button
                    variant="outline"
                    size="icon"
                    onClick={() => restore.mutate(photo.id)}
                    disabled={restore.isPending}
                    aria-label="Restore photo"
                  >
                    <RotateCcw />
                  </Button>
                </figcaption>
              </figure>
            ))}
            {!trashPhotos.isLoading && trashPhotos.data?.length === 0 && (
              <p className="col-span-full rounded-xl border border-dashed border-border p-10 text-center text-sm text-muted-foreground">
                Photo trash is empty.
              </p>
            )}
          </div>
        ) : activeGroup ? (
          <>
            <div className="mb-5 flex items-center justify-between gap-3">
              <p className="text-sm text-muted-foreground">{activeGroup.photos.length} photos</p>
              {canManage && (
                <Button
                  onClick={() => {
                    setUploadEventId(activeGroup.id === "unsorted" ? "" : activeGroup.id);
                    setShowUpload(true);
                  }}
                >
                  <Upload />
                  Add photos
                </Button>
              )}
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
              {activeGroup.photos.map((photo, index) => (
                <figure
                  key={photo.id}
                  className="group relative aspect-square overflow-hidden rounded-xl border border-border bg-card"
                >
                  <button
                    type="button"
                    className="size-full"
                    onClick={() => openPreview(index)}
                    aria-label={`Preview ${photo.caption || "gallery photo"}`}
                  >
                    <img
                      src={photo.image_url}
                      alt={photo.caption || "Gallery photo"}
                      className="size-full object-cover transition duration-300 group-hover:scale-105"
                    />
                  </button>
                  {canManage && (
                    <div className="absolute inset-x-2 bottom-2 flex translate-y-2 items-center gap-2 opacity-0 transition group-hover:translate-y-0 group-hover:opacity-100 focus-within:translate-y-0 focus-within:opacity-100">
                      <select
                        aria-label="Move photo to event"
                        value={photo.event_id ?? ""}
                        onChange={(event) => move.mutate({ photo, eventId: event.target.value })}
                        className="h-9 min-w-0 flex-1 rounded-lg border border-border bg-background/95 px-2 text-xs"
                      >
                        <option value="">Unsorted</option>
                        {events.data?.map((event) => (
                          <option key={event.id} value={event.id}>
                            {event.title}
                          </option>
                        ))}
                      </select>
                      <Button
                        type="button"
                        variant="destructive"
                        size="icon"
                        className="size-9 shrink-0"
                        onClick={() => setConfirmDelete(photo)}
                        aria-label="Delete photo"
                      >
                        <Trash2 />
                      </Button>
                    </div>
                  )}
                </figure>
              ))}
            </div>
          </>
        ) : (
          <>
            {canManage && (
              <div className="mb-5 flex justify-end">
                <Button variant="outline" onClick={() => setShowUpload(true)}>
                  <ImagePlus />
                  Upload photos
                </Button>
              </div>
            )}
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {groups.map((group) => (
                <button
                  key={group.id}
                  type="button"
                  onClick={() => setSelectedGroup(group.id)}
                  className="group overflow-hidden rounded-2xl border border-border bg-card text-left transition hover:-translate-y-1 hover:shadow-md"
                >
                  <div className="relative aspect-[4/3] bg-muted">
                    {group.cover ? (
                      <img
                        src={group.cover}
                        alt=""
                        className="size-full object-cover transition duration-300 group-hover:scale-105"
                      />
                    ) : (
                      <div className="flex size-full items-center justify-center">
                        <Image className="size-8 text-muted-foreground" />
                      </div>
                    )}
                    <span className="absolute bottom-3 right-3 rounded-full bg-background/90 px-3 py-1 text-xs font-semibold">
                      {group.photos.length} photos
                    </span>
                  </div>
                  <div className="p-4">
                    <h2 className="font-display text-xl font-semibold">{group.title}</h2>
                    {group.id !== "unsorted" && (
                      <p className="mt-1 text-xs text-muted-foreground">Past or current event</p>
                    )}
                  </div>
                </button>
              ))}
            </div>
            {!photos.isLoading && photos.data?.length === 0 && (
              <p className="mt-6 rounded-xl border border-dashed border-border p-10 text-center text-sm text-muted-foreground">
                Your gallery is empty.
              </p>
            )}
          </>
        )}
      </DashboardContent>

      {showUpload && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !upload.isPending) setShowUpload(false);
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="gallery-upload-title"
            className="w-full max-w-lg rounded-2xl border border-border bg-background p-5 shadow-2xl sm:p-6"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 id="gallery-upload-title" className="font-display text-xl font-semibold">
                  Upload photos
                </h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  Choose multiple images and optionally assign an event.
                </p>
              </div>
              <Button
                variant="ghost"
                size="icon"
                onClick={() => setShowUpload(false)}
                disabled={upload.isPending}
                aria-label="Close upload"
              >
                <X />
              </Button>
            </div>
            <div className="mt-5 space-y-4">
              <div>
                <Label htmlFor="gallery-files">Photos</Label>
                <Input
                  ref={fileInput}
                  id="gallery-files"
                  className="mt-2"
                  type="file"
                  accept="image/*"
                  multiple
                  onChange={(event) => setFiles(Array.from(event.target.files ?? []))}
                />
              </div>
              <p className="text-xs text-muted-foreground">{files.length} files selected</p>
              <div>
                <Label htmlFor="gallery-event">Event assignment</Label>
                <select
                  id="gallery-event"
                  value={uploadEventId}
                  onChange={(event) => setUploadEventId(event.target.value)}
                  className="mt-2 h-10 w-full rounded-lg border border-input bg-background px-3 text-sm"
                >
                  <option value="">Unsorted</option>
                  {events.data?.map((event) => (
                    <option key={event.id} value={event.id}>
                      {event.title}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="mt-6 flex justify-end gap-2">
              <Button
                variant="outline"
                onClick={() => setShowUpload(false)}
                disabled={upload.isPending}
              >
                Cancel
              </Button>
              <Button onClick={() => upload.mutate()} disabled={!files.length || upload.isPending}>
                <Upload />
                {upload.isPending ? "Uploading..." : `Upload ${files.length || ""} photos`}
              </Button>
            </div>
          </section>
        </div>
      )}

      {preview && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Photo preview"
          onClick={() => setPreviewIndex(null)}
        >
          <Button
            variant="ghost"
            size="icon"
            className="absolute right-4 top-4 text-white hover:bg-white/10"
            onClick={() => setPreviewIndex(null)}
            aria-label="Close preview"
          >
            <X />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="absolute left-3 top-1/2 -translate-y-1/2 text-white hover:bg-white/10"
            onClick={(event) => {
              event.stopPropagation();
              stepPreview(-1);
            }}
            aria-label="Previous photo"
          >
            <ChevronLeft />
          </Button>
          <img
            src={preview.image_url}
            alt={preview.caption || "Gallery photo"}
            className="max-h-[86vh] max-w-[88vw] rounded-xl object-contain"
            onClick={(event) => event.stopPropagation()}
          />
          <Button
            variant="ghost"
            size="icon"
            className="absolute right-3 top-1/2 -translate-y-1/2 text-white hover:bg-white/10"
            onClick={(event) => {
              event.stopPropagation();
              stepPreview(1);
            }}
            aria-label="Next photo"
          >
            <ChevronRight />
          </Button>
          {canManage && (
            <Button
              variant="destructive"
              size="icon"
              className="absolute bottom-5 right-5"
              onClick={(event) => {
                event.stopPropagation();
                setConfirmDelete(preview);
              }}
              aria-label="Delete photo"
            >
              <Trash2 />
            </Button>
          )}
        </div>
      )}

      {confirmDelete && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/70 p-5"
          onClick={() => {
            if (!remove.isPending) setConfirmDelete(null);
          }}
        >
          <div
            role="alertdialog"
            aria-modal="true"
            className="w-full max-w-md rounded-2xl border border-border bg-background p-6 shadow-2xl"
            onClick={(event) => event.stopPropagation()}
          >
            <h2 className="font-display text-xl font-semibold">Move photo to trash?</h2>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
              The photo can be restored from Trash during its 30-day retention period.
            </p>
            <div className="mt-6 flex justify-end gap-2">
              <Button
                variant="outline"
                onClick={() => setConfirmDelete(null)}
                disabled={remove.isPending}
              >
                Cancel
              </Button>
              <Button
                variant="destructive"
                onClick={() => remove.mutate(confirmDelete)}
                disabled={remove.isPending}
              >
                {remove.isPending ? "Moving..." : "Move to trash"}
              </Button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
