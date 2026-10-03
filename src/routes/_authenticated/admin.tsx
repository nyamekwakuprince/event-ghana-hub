import { useEffect, useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Copy, LogOut, Plus, Save } from "lucide-react";
import { toast } from "sonner";

import { Brand } from "@/components/brand";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/integrations/supabase/client";
import { useRoles, useSession } from "@/lib/auth";
import { defaultBrandPalette } from "@/lib/org";

export const Route = createFileRoute("/_authenticated/admin")({
  head: () => ({
    meta: [
      { title: "Platform admin — EventHub" },
      { name: "description", content: "Create organizations and issue owner invites on EventHub." },
      { property: "og:title", content: "Platform admin — EventHub" },
      {
        property: "og:description",
        content: "Create organizations and issue owner invites on EventHub.",
      },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: AdminPage,
});

function slugify(value: string) {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

function AdminPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user, loading: sessionLoading } = useSession();
  const {
    isPlatformAdmin,
    loading: rolesLoading,
    error: rolesError,
    retry: retryRoles,
  } = useRoles(user?.id, !sessionLoading);

  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [bio, setBio] = useState("");
  const [feePercent, setFeePercent] = useState("7");
  const [ownerEmail, setOwnerEmail] = useState("");
  const [inviteLink, setInviteLink] = useState<string | null>(null);
  const [subaccountCodes, setSubaccountCodes] = useState<Record<string, string>>({});

  const orgs = useQuery({
    queryKey: ["organizations"],
    enabled: isPlatformAdmin,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("organizations")
        .select(
          "id, name, slug, status, platform_fee_percent, paystack_subaccount_code, created_at",
        )
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
  });

  const saveSubaccountCode = useMutation({
    mutationFn: async ({ organizationId, code }: { organizationId: string; code: string }) => {
      const { error } = await supabase
        .from("organizations")
        .update({ paystack_subaccount_code: code.trim() || null })
        .eq("id", organizationId);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["organizations"] });
      toast.success("Paystack subaccount code saved");
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const createOrg = useMutation({
    mutationFn: async () => {
      const finalSlug = slug ? slugify(slug) : slugify(name);
      const { data: org, error } = await supabase
        .from("organizations")
        .insert({
          name,
          slug: finalSlug,
          bio: bio || null,
          brand_palette: defaultBrandPalette,
          platform_fee_percent: Number(feePercent),
        })
        .select("id, name")
        .single();
      if (error) throw error;

      const { data: invite, error: inviteError } = await supabase
        .from("invites")
        .insert({
          organization_id: org.id,
          email: ownerEmail.trim().toLowerCase(),
          role: "org_owner",
          invited_by: user?.id ?? null,
        })
        .select("token")
        .single();
      if (inviteError) throw inviteError;
      return `${window.location.origin}/invite/${invite.token}`;
    },
    onSuccess: (link) => {
      setInviteLink(link);
      setName("");
      setSlug("");
      setBio("");
      setOwnerEmail("");
      queryClient.invalidateQueries({ queryKey: ["organizations"] });
      toast.success("Organization created and owner invite generated");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  async function signOut() {
    await queryClient.cancelQueries();
    queryClient.clear();
    await supabase.auth.signOut();
    navigate({ to: "/login", replace: true });
  }

  if (sessionLoading || rolesLoading) {
    return <CenteredNote text="Loading your workspace…" />;
  }

  if (rolesError) {
    return (
      <CenteredNote
        text={`We couldn't verify your platform role: ${rolesError}`}
        action={
          <Button className="mt-4" variant="outline" onClick={retryRoles}>
            Retry role check
          </Button>
        }
      />
    );
  }

  if (!isPlatformAdmin) {
    return <RedirectToDashboard />;
  }

  return (
    <div className="min-h-screen">
      <header className="border-b border-border/60 bg-card/60 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between px-4 sm:px-6">
          <Brand />
          <div className="flex items-center gap-3">
            <Badge variant="secondary" className="hidden sm:inline-flex">
              Platform admin
            </Badge>
            <Button variant="ghost" size="sm" onClick={signOut}>
              <LogOut className="size-4" />
              Sign out
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-8 px-4 py-8 sm:px-6">
        <div>
          <h1 className="text-2xl font-semibold sm:text-3xl">Organizations</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Create an organizer account and send its owner a one-time invite link.
          </p>
        </div>

        <section className="surface-card p-5 sm:p-6">
          <h2 className="flex items-center gap-2 text-lg font-semibold">
            <Plus className="size-4 text-primary" />
            New organization
          </h2>
          <form
            className="mt-5 grid gap-4 sm:grid-cols-2"
            onSubmit={(e) => {
              e.preventDefault();
              createOrg.mutate();
            }}
          >
            <div className="space-y-2">
              <Label htmlFor="org-name">Organization name</Label>
              <Input
                id="org-name"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Accra Live Events"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="org-slug">Slug</Label>
              <Input
                id="org-slug"
                value={slug}
                onChange={(e) => setSlug(e.target.value)}
                placeholder={name ? slugify(name) : "accra-live-events"}
              />
            </div>
            <div className="space-y-2 sm:col-span-2">
              <Label htmlFor="org-bio">Short bio</Label>
              <Textarea
                id="org-bio"
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                placeholder="What this organizer is known for."
                rows={3}
              />
            </div>
            <div className="space-y-2">
              <Label>Brand palette</Label>
              <p className="text-sm text-muted-foreground">
                New organizations start with the EventHub default palette and can customize it from
                Settings.
              </p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="fee">Platform fee %</Label>
              <Input
                id="fee"
                type="number"
                step="0.5"
                min="0"
                max="100"
                value={feePercent}
                onChange={(e) => setFeePercent(e.target.value)}
              />
            </div>
            <div className="space-y-2 sm:col-span-2">
              <Label htmlFor="owner-email">Owner email (invite goes to this address)</Label>
              <Input
                id="owner-email"
                type="email"
                required
                value={ownerEmail}
                onChange={(e) => setOwnerEmail(e.target.value)}
                placeholder="owner@organisation.com"
              />
            </div>
            <div className="sm:col-span-2">
              <Button type="submit" disabled={createOrg.isPending}>
                {createOrg.isPending ? "Creating…" : "Create organization & invite owner"}
              </Button>
            </div>
          </form>

          {inviteLink && (
            <div className="mt-5 rounded-lg border border-primary/30 bg-secondary/50 p-4">
              <p className="text-sm font-medium">One-time owner invite link</p>
              <p className="mt-1 text-xs text-muted-foreground">
                Valid for 14 days and usable once. Share it with the owner directly.
              </p>
              <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                <Input readOnly value={inviteLink} className="font-mono text-xs" />
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    navigator.clipboard.writeText(inviteLink);
                    toast.success("Invite link copied");
                  }}
                >
                  <Copy className="size-4" />
                  Copy
                </Button>
              </div>
            </div>
          )}
        </section>

        <section className="surface-card overflow-hidden">
          <div className="border-b border-border/60 px-5 py-4">
            <h2 className="text-lg font-semibold">Organizations and Paystack subaccounts</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Platform admins only. Enter each organizer’s subaccount code after creating it in
              Paystack.
            </p>
          </div>
          {orgs.isLoading && <p className="p-5 text-sm text-muted-foreground">Loading…</p>}
          {orgs.data?.length === 0 && (
            <p className="p-5 text-sm text-muted-foreground">No organizations yet.</p>
          )}
          <ul className="divide-y divide-border/60">
            {orgs.data?.map((org) => (
              <li
                key={org.id}
                className="flex flex-col gap-1 px-5 py-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div>
                  <p className="font-medium">{org.name}</p>
                  <p className="text-xs text-muted-foreground">/{org.slug}</p>
                </div>
                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                  <Badge variant="secondary">{org.status}</Badge>
                  <span>{org.platform_fee_percent}% platform fee</span>
                </div>
                <form
                  className="flex w-full gap-2 sm:max-w-md"
                  onSubmit={(event) => {
                    event.preventDefault();
                    saveSubaccountCode.mutate({
                      organizationId: org.id,
                      code: subaccountCodes[org.id] ?? org.paystack_subaccount_code ?? "",
                    });
                  }}
                >
                  <Input
                    aria-label={`${org.name} Paystack subaccount code`}
                    value={subaccountCodes[org.id] ?? org.paystack_subaccount_code ?? ""}
                    onChange={(event) =>
                      setSubaccountCodes((current) => ({
                        ...current,
                        [org.id]: event.target.value,
                      }))
                    }
                    placeholder="ACCT_..."
                    className="font-mono text-xs"
                  />
                  <Button
                    type="submit"
                    variant="outline"
                    size="sm"
                    disabled={saveSubaccountCode.isPending}
                  >
                    <Save className="size-4" />
                    Save
                  </Button>
                </form>
              </li>
            ))}
          </ul>
        </section>
      </main>
    </div>
  );
}

function CenteredNote({ text, action }: { text: string; action?: React.ReactNode }) {
  return (
    <div className="flex min-h-screen items-center justify-center px-4">
      <div className="surface-card max-w-sm p-6 text-center">
        <p className="text-sm text-muted-foreground">{text}</p>
        {action && <div className="mt-4">{action}</div>}
      </div>
    </div>
  );
}

function RedirectToDashboard() {
  const navigate = useNavigate();
  useEffect(() => {
    navigate({ to: "/dashboard", replace: true });
  }, [navigate]);
  return <CenteredNote text="Taking you to your dashboard…" />;
}
