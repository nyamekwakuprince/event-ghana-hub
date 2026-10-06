import { useEffect, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";

import { Brand } from "@/components/brand";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { useSession } from "@/lib/auth";

export const Route = createFileRoute("/invite/$token")({
  head: () => ({
    meta: [
      { title: "Accept your invite — EventHub" },
      {
        name: "description",
        content: "Accept your EventHub invitation and join your organization.",
      },
      { property: "og:title", content: "Accept your invite — EventHub" },
      {
        property: "og:description",
        content: "Accept your EventHub invitation and join your organization.",
      },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: InvitePage,
});

type Preview = {
  email: string;
  role: string;
  organization_name: string;
  expires_at: string;
  valid: boolean;
};

function InvitePage() {
  const { token } = Route.useParams();
  const navigate = useNavigate();
  const { session } = useSession();
  const [preview, setPreview] = useState<Preview | null | "missing">(null);
  const [fullName, setFullName] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    supabase.rpc("get_invite_preview", { _token: token }).then(({ data, error }) => {
      if (error || !data || data.length === 0) {
        setPreview("missing");
        return;
      }
      setPreview(data[0] as Preview);
    });
  }, [token]);

  async function acceptWithSession() {
    const { error } = await supabase.rpc("accept_invite", { _token: token });
    if (error) {
      toast.error(error.message);
      return false;
    }
    return true;
  }

  async function handleJoin() {
    setBusy(true);
    const ok = await acceptWithSession();
    setBusy(false);
    if (ok) {
      toast.success("You have joined the organization");
      navigate({ to: "/dashboard", replace: true });
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (preview === null || preview === "missing") return;
    setBusy(true);
    const { error } = await supabase.auth.signUp({
      email: preview.email,
      password,
      options: {
        data: { full_name: fullName },
        emailRedirectTo: window.location.origin,
      },
    });
    if (error) {
      setBusy(false);
      toast.error(error.message);
      return;
    }
    const { data: sessionData } = await supabase.auth.getSession();
    if (!sessionData.session) {
      const signIn = await supabase.auth.signInWithPassword({
        email: preview.email,
        password,
      });
      if (signIn.error) {
        setBusy(false);
        toast.error("Account created. Please confirm your email, then sign in.");
        return;
      }
    }
    const ok = await acceptWithSession();
    setBusy(false);
    if (ok) {
      toast.success(`Welcome to ${preview.organization_name}`);
      navigate({ to: "/dashboard", replace: true });
    }
  }

  return (
    <div className="hero-gradient flex min-h-screen flex-col">
      <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6">
        <Brand />
      </div>
      <div className="flex flex-1 items-center justify-center px-4 pb-16">
        <div className="surface-card w-full max-w-sm p-6 sm:p-8">
          {preview === null && (
            <p className="text-sm text-muted-foreground">Checking your invite…</p>
          )}

          {preview === "missing" && (
            <InviteProblem message="This invite link is not valid. Ask your organizer for a new one." />
          )}

          {preview !== null && preview !== "missing" && !preview.valid && (
            <InviteProblem message="This invite has already been used or has expired." />
          )}

          {preview !== null && preview !== "missing" && preview.valid && (
            <>
              <h1 className="text-2xl font-semibold">Join {preview.organization_name}</h1>
              <p className="mt-1 text-sm text-muted-foreground">
                Invited as {preview.role === "org_owner" ? "organization owner" : "team member"} ·{" "}
                {preview.email}
              </p>

              {session ? (
                <div className="mt-6 space-y-4">
                  <p className="text-sm text-muted-foreground">
                    You are signed in as {session.user.email}.
                  </p>
                  <Button className="w-full" onClick={handleJoin} disabled={busy}>
                    {busy ? "Joining…" : "Join organization"}
                  </Button>
                </div>
              ) : (
                <form onSubmit={handleSubmit} className="mt-6 space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="name">Full name</Label>
                    <Input
                      id="name"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Ama Mensah"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="password">Create a password</Label>
                    <Input
                      id="password"
                      type="password"
                      required
                      minLength={8}
                      autoComplete="new-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                    />
                  </div>
                  <Button type="submit" className="w-full" disabled={busy}>
                    {busy ? "Creating account…" : "Create account & join"}
                  </Button>
                </form>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function InviteProblem({ message }: { message: string }) {
  return (
    <div className="text-center">
      <h1 className="text-xl font-semibold">Invite unavailable</h1>
      <p className="mt-2 text-sm text-muted-foreground">{message}</p>
      <Button asChild variant="outline" className="mt-6 w-full">
        <Link to="/">Back home</Link>
      </Button>
    </div>
  );
}
