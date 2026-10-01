import { useEffect, useState } from "react";
import type { Session, User } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";

export type AppRole = "platform_admin" | "org_owner" | "org_member";

export function useSession() {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;

    async function initializeSession() {
      const { data, error } = await supabase.auth.getSession();
      if (!active) return;
      if (error) console.error("[auth] getSession failed", error);
      setSession(data.session);
      setLoading(false);

      const { data: sub } = supabase.auth.onAuthStateChange((_event, next) => {
        if (!active) return;
        setSession(next);
        setLoading(false);
      });

      return () => sub.subscription.unsubscribe();
    }

    let unsubscribe: (() => void) | undefined;
    initializeSession().then((cleanup) => {
      unsubscribe = cleanup;
      if (!active) cleanup?.();
    });

    return () => {
      active = false;
      unsubscribe?.();
    };
  }, []);

  return { session, user: (session?.user ?? null) as User | null, loading };
}

export function useRoles(userId: string | undefined) {
  const [roles, setRoles] = useState<AppRole[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadedUserId, setLoadedUserId] = useState<string | undefined>();

  useEffect(() => {
    let active = true;
    if (!userId) {
      setRoles([]);
      setLoading(false);
      setLoadedUserId(undefined);
      return;
    }
    setLoading(true);
    setLoadedUserId(undefined);
    supabase
      .from("user_roles")
      .select("role")
      .eq("user_id", userId)
      .then(({ data }) => {
        if (!active) return;
        setRoles((data ?? []).map((r) => r.role as AppRole));
        setLoadedUserId(userId);
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [userId]);

  return {
    roles,
    loading: loading || (!!userId && loadedUserId !== userId),
    isPlatformAdmin: roles.includes("platform_admin"),
  };
}
