import { useEffect, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";

export type AppRole = "platform_admin" | "org_owner" | "org_member";

export function useSession() {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    let receivedAuthEvent = false;

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      receivedAuthEvent = true;
      if (!active) return;
      setSession(nextSession);
      setLoading(false);
    });

    supabase.auth
      .getSession()
      .then(({ data, error }) => {
        if (!active || receivedAuthEvent) return;
        if (error) console.error("[auth] getSession failed", error);
        setSession(data.session);
        setLoading(false);
      })
      .catch((error: unknown) => {
        if (!active || receivedAuthEvent) return;
        console.error("[auth] getSession failed", error);
        setSession(null);
        setLoading(false);
      });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  return { session, user: session?.user ?? null, loading };
}

export function useRoles(userId: string | undefined, sessionReady: boolean) {
  const [roles, setRoles] = useState<AppRole[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadedUserId, setLoadedUserId] = useState<string | undefined>();
  const [error, setError] = useState<string | null>(null);
  const [retryCount, setRetryCount] = useState(0);

  useEffect(() => {
    let active = true;

    if (!sessionReady) {
      setRoles([]);
      setLoading(true);
      setLoadedUserId(undefined);
      setError(null);
      return () => {
        active = false;
      };
    }

    if (!userId) {
      setRoles([]);
      setLoading(false);
      setLoadedUserId(undefined);
      setError(null);
      return;
    }

    setLoading(true);
    setLoadedUserId(undefined);
    setRoles([]);
    setError(null);

    async function loadRoles() {
      try {
        const { data, error: queryError } = await supabase
          .from("user_roles")
          .select("role")
          .eq("user_id", userId!);
        if (!active) return;
        if (queryError) {
          console.error("[auth] loading user roles failed", queryError);
          setError(queryError.message);
          setRoles([]);
        } else {
          setRoles((data ?? []).map((row) => row.role as AppRole));
        }
        setLoadedUserId(userId);
        setLoading(false);
      } catch (queryError) {
        if (!active) return;
        console.error("[auth] loading user roles failed", queryError);
        setError(
          queryError instanceof Error
            ? queryError.message
            : typeof queryError === "object" &&
                queryError !== null &&
                "message" in queryError &&
                typeof queryError.message === "string"
              ? queryError.message
              : String(queryError),
        );
        setRoles([]);
        setLoadedUserId(userId);
        setLoading(false);
      }
    }

    void loadRoles();

    return () => {
      active = false;
    };
  }, [retryCount, sessionReady, userId]);

  const roleLoadedForUser = !userId || loadedUserId === userId;
  const roleReady = sessionReady && !loading && roleLoadedForUser && !error;

  return {
    roles,
    loading: loading || !sessionReady || (!!userId && loadedUserId !== userId),
    error,
    retry: () => setRetryCount((count) => count + 1),
    isPlatformAdmin: roleReady && roles.includes("platform_admin"),
  };
}
