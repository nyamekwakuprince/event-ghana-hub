import { useEffect, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";

import { Brand } from "@/components/brand";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { useRoles, useSession } from "@/lib/auth";

export const Route = createFileRoute("/login")({
  head: () => ({
    meta: [
      { title: "Sign in — EventHub" },
      { name: "description", content: "Sign in to your EventHub organizer account." },
      { property: "og:title", content: "Sign in — EventHub" },
      { property: "og:description", content: "Sign in to your EventHub organizer account." },
    ],
  }),
  component: LoginPage,
});

function LoginPage() {
  const navigate = useNavigate();
  const { session, loading: sessionLoading } = useSession();
  const {
    isPlatformAdmin,
    loading: rolesLoading,
    error: rolesError,
    retry: retryRoles,
  } = useRoles(session?.user?.id, !sessionLoading);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!session || sessionLoading || rolesLoading || rolesError) return;
    navigate({ to: isPlatformAdmin ? "/admin" : "/dashboard", replace: true });
  }, [session, sessionLoading, rolesLoading, rolesError, isPlatformAdmin, navigate]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    setBusy(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success("Welcome back");
  }

  return (
    <div className="hero-gradient flex min-h-screen flex-col">
      <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6">
        <Brand />
      </div>
      <div className="flex flex-1 items-center justify-center px-4 pb-16">
        <div className="surface-card w-full max-w-sm p-6 sm:p-8">
          <h1 className="text-2xl font-semibold">Sign in</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            EventHub accounts are created by invitation only.
          </p>
          {rolesError && (
            <div className="mt-4 rounded-md border border-destructive/40 bg-destructive/5 p-3 text-sm">
              <p role="alert">We couldn’t verify your account role: {rolesError}</p>
              <Button className="mt-3" type="button" variant="outline" onClick={retryRoles}>
                Retry role check
              </Button>
            </div>
          )}
          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div className="space-y-2">
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@organisation.com"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="password">Password</Label>
              <Input
                id="password"
                type="password"
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>
            <Button type="submit" className="w-full" disabled={busy}>
              {busy ? "Signing in…" : "Sign in"}
            </Button>
          </form>
          <p className="mt-6 text-center text-sm text-muted-foreground">
            Have an invite link? Open it to create your account.{" "}
            <Link to="/" className="font-medium text-primary underline-offset-4 hover:underline">
              Back home
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
