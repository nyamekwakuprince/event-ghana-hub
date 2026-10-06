import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ChevronDown, ImagePlus, RefreshCw, Save } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/integrations/supabase/client";
import { generatePalettes, resolveColorInput } from "@/lib/palette";
import {
  brandStyle,
  defaultBrandPalette,
  normalizeBrandPalette,
  useMyOrg,
  useLogoUrl,
  type BrandPalette,
} from "@/lib/org";
import { DashboardContent, DashboardHeader } from "./dashboard";

export const Route = createFileRoute("/_authenticated/dashboard/settings")({
  component: SettingsPage,
});

function SettingsPage() {
  const { org, isOwner } = useMyOrg();
  const queryClient = useQueryClient();
  const logoUrl = useLogoUrl(org?.logo_url);
  const [name, setName] = useState("");
  const [bio, setBio] = useState("");
  const [palette, setPalette] = useState<BrandPalette>(defaultBrandPalette);
  const [baseColor, setBaseColor] = useState(defaultBrandPalette.primary);
  const [baseColorInput, setBaseColorInput] = useState(defaultBrandPalette.primary);
  const [baseColorError, setBaseColorError] = useState(false);
  const [generation, setGeneration] = useState(0);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [logo, setLogo] = useState<File | null>(null);
  useEffect(() => {
    if (org) {
      const savedPalette = normalizeBrandPalette(org.brand_palette);
      setName(org.name);
      setBio(org.bio ?? "");
      setPalette(savedPalette);
      setBaseColor(savedPalette.primary);
      setBaseColorInput(savedPalette.primary);
    }
  }, [org]);

  const candidates = generatePalettes(baseColor, generation);

  const save = useMutation({
    mutationFn: async () => {
      if (!org) throw new Error("Organization not found");
      let logoPath = org.logo_url;
      if (logo) {
        const extension = logo.name.split(".").pop() || "jpg";
        logoPath = `${org.id}/${crypto.randomUUID()}.${extension}`;
        const { error: uploadError } = await supabase.storage
          .from("org-logos")
          .upload(logoPath, logo, { contentType: logo.type, upsert: false });
        if (uploadError) throw uploadError;
      }
      const { error } = await supabase
        .from("organizations")
        .update({
          name: name.trim(),
          bio: bio.trim() || null,
          brand_palette: palette,
          logo_url: logoPath,
        })
        .eq("id", org.id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["my-organization"] });
      queryClient.invalidateQueries({ queryKey: ["public-organization", org?.slug] });
      setLogo(null);
      toast.success("Organization settings saved");
    },
    onError: (error: Error) => toast.error(error.message),
  });

  return (
    <div className="org-themed" style={brandStyle(palette)}>
      <DashboardHeader eyebrow="Settings" title="Organization settings" />
      <DashboardContent>
        <section className="surface-card p-5 sm:p-6">
          <form
            className="space-y-5"
            onSubmit={(event) => {
              event.preventDefault();
              save.mutate();
            }}
          >
            <div className="space-y-2">
              <Label htmlFor="org-name">Organization name</Label>
              <Input
                id="org-name"
                required
                value={name}
                onChange={(event) => setName(event.target.value)}
                disabled={!isOwner}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="org-slug">Slug</Label>
              <Input id="org-slug" value={org?.slug ?? ""} readOnly />
            </div>
            <div className="space-y-2">
              <Label htmlFor="org-bio">Bio</Label>
              <Textarea
                id="org-bio"
                value={bio}
                onChange={(event) => setBio(event.target.value)}
                rows={4}
                disabled={!isOwner}
              />
            </div>
            <section className="space-y-4 rounded-lg border border-border/70 bg-secondary/30 p-4 sm:p-5">
              <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                <Label htmlFor="base-color" className="text-sm font-semibold">
                  Base colour
                </Label>
                <div className="flex items-center gap-2">
                  <input
                    id="base-color"
                    type="color"
                    value={baseColor}
                    onChange={(event) => {
                      setBaseColor(event.target.value);
                      setBaseColorInput(event.target.value);
                      setBaseColorError(false);
                      setGeneration(0);
                    }}
                    disabled={!isOwner}
                    className="size-11 cursor-pointer rounded-md border border-input bg-background"
                  />
                  <Input
                    aria-label="Type a colour name or hex value"
                    value={baseColorInput}
                    onChange={(event) => {
                      setBaseColorInput(event.target.value);
                      setBaseColorError(false);
                    }}
                    onBlur={() => {
                      const resolved = resolveColorInput(baseColorInput);
                      if (resolved) {
                        setBaseColor(resolved);
                        setBaseColorInput(resolved);
                        setBaseColorError(false);
                        setGeneration(0);
                      } else setBaseColorError(true);
                    }}
                    onKeyDown={(event) => {
                      if (event.key === "Enter") {
                        event.preventDefault();
                        event.currentTarget.blur();
                      }
                    }}
                    placeholder="e.g. coral or #1f6f5c"
                    disabled={!isOwner}
                    className={`w-40 font-mono text-xs uppercase ${baseColorError ? "border-destructive" : ""}`}
                  />
                </div>
              </div>
              {baseColorError && (
                <p className="text-xs text-destructive">
                  Enter any valid CSS colour name, hex value, rgb(...), or hsl(...) value.
                </p>
              )}
              {candidates.length === 0 && (
                <p className="rounded-md border border-accent/40 bg-accent/10 p-3 text-sm text-muted-foreground">
                  No suitable themes are available for this base colour. Choose a lighter or more
                  colourful base to generate palettes.
                </p>
              )}
              <div className="grid gap-3 sm:grid-cols-2">
                {candidates.map(({ name, palette: candidate, colors }) => {
                  const selected = JSON.stringify(candidate) === JSON.stringify(palette);
                  return (
                    <button
                      type="button"
                      key={name}
                      onClick={() => setPalette(candidate)}
                      disabled={!isOwner}
                      className={`surface-card overflow-hidden text-left transition-all ${selected ? "ring-2 ring-primary" : "hover:-translate-y-0.5"}`}
                      aria-pressed={selected}
                    >
                      <div className="flex h-16">
                        {colors.map((color, index) => (
                          <span
                            key={`${color}-${index}`}
                            className="min-w-0 flex-1"
                            style={{ backgroundColor: color }}
                          />
                        ))}
                      </div>
                      <div className="flex items-center justify-between gap-3 px-3 py-2.5">
                        <span className="text-sm font-semibold">{name}</span>
                        <span className="text-xs text-muted-foreground">
                          {selected ? "Selected" : "Use palette"}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
              <Button
                type="button"
                variant="outline"
                onClick={() => setGeneration((value) => value + 1)}
                disabled={!isOwner || candidates.length === 0}
              >
                <RefreshCw />
                Generate more
              </Button>
            </section>
            <Collapsible open={advancedOpen} onOpenChange={setAdvancedOpen}>
              <CollapsibleTrigger asChild>
                <Button type="button" variant="ghost" className="w-full justify-between">
                  <span>Advanced: fine-tune colours</span>
                  <ChevronDown
                    className={`transition-transform ${advancedOpen ? "rotate-180" : ""}`}
                  />
                </Button>
              </CollapsibleTrigger>
              <CollapsibleContent className="mt-2 grid gap-4 rounded-lg border border-border/70 p-4 sm:grid-cols-2">
                {(["primary", "secondary", "accent", "text"] as const).map((role) => (
                  <div className="space-y-2" key={role}>
                    <Label htmlFor={`org-${role}`}>
                      {role.charAt(0).toUpperCase() + role.slice(1)}
                    </Label>
                    <div className="flex items-center gap-3">
                      <input
                        id={`org-${role}`}
                        type="color"
                        value={palette[role]}
                        onChange={(event) =>
                          setPalette((current) => ({ ...current, [role]: event.target.value }))
                        }
                        disabled={!isOwner}
                        className="h-10 w-14 cursor-pointer rounded-md border border-input bg-background"
                      />
                      <span
                        className="size-8 shrink-0 rounded-md border border-border"
                        style={{ backgroundColor: palette[role] }}
                        aria-label={`${role} preview`}
                      />
                      <Input
                        value={palette[role]}
                        onChange={(event) =>
                          setPalette((current) => ({ ...current, [role]: event.target.value }))
                        }
                        disabled={!isOwner}
                      />
                    </div>
                  </div>
                ))}
              </CollapsibleContent>
            </Collapsible>
            <div className="space-y-2">
              <Label htmlFor="org-logo">Logo</Label>
              <div className="flex items-center gap-4">
                <div className="flex size-16 items-center justify-center overflow-hidden rounded-lg border border-border bg-secondary">
                  {logo ? (
                    <img
                      src={URL.createObjectURL(logo)}
                      alt="Selected organization logo"
                      className="size-full object-cover"
                    />
                  ) : logoUrl ? (
                    <img src={logoUrl} alt="Organization logo" className="size-full object-cover" />
                  ) : (
                    <ImagePlus className="text-muted-foreground" />
                  )}
                </div>
                <Input
                  id="org-logo"
                  type="file"
                  accept="image/*"
                  onChange={(event) => setLogo(event.target.files?.[0] ?? null)}
                  disabled={!isOwner}
                />
              </div>
            </div>
            {isOwner ? (
              <Button type="submit" disabled={save.isPending}>
                <Save />
                {save.isPending ? "Saving..." : "Save settings"}
              </Button>
            ) : (
              <p className="text-sm text-muted-foreground">
                Only organization owners can edit settings.
              </p>
            )}
          </form>
        </section>
      </DashboardContent>
    </div>
  );
}
