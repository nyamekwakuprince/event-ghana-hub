import { queryOptions, useQuery } from "@tanstack/react-query";
import type { CSSProperties } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useSession } from "@/lib/auth";

export type MyOrg = {
  id: string;
  name: string;
  slug: string;
  bio: string | null;
  logo_url: string | null;
  brand_palette: BrandPalette;
  status: string;
  platform_fee_percent: number;
};

export type BrandPalette = {
  primary: string;
  secondary: string;
  accent: string;
  text: string;
};

export const defaultBrandPalette: BrandPalette = {
  primary: "#1F6F5C",
  secondary: "#F3F0E4",
  accent: "#D6A84F",
  text: "#18352D",
};

export function normalizeBrandPalette(value: unknown): BrandPalette {
  if (!value || typeof value !== "object") return defaultBrandPalette;
  const candidate = value as Partial<BrandPalette>;
  return {
    primary:
      typeof candidate.primary === "string" ? candidate.primary : defaultBrandPalette.primary,
    secondary:
      typeof candidate.secondary === "string" ? candidate.secondary : defaultBrandPalette.secondary,
    accent: typeof candidate.accent === "string" ? candidate.accent : defaultBrandPalette.accent,
    text: typeof candidate.text === "string" ? candidate.text : defaultBrandPalette.text,
  };
}

export function brandStyle(palette: unknown): CSSProperties {
  const colors = normalizeBrandPalette(palette);
  return {
    "--org-primary": "#111827",
    "--org-secondary": "#f4f4f5",
    "--org-accent": colors.accent,
    "--org-text": "#111827",
    "--org-surface": "#ffffff",
    "--org-surface-light": "#f4f4f5",
    "--org-muted": "#6b7280",
    "--org-border": "rgb(17 24 39 / 12%)",
  } as CSSProperties;
}

export type Membership = {
  role: "org_owner" | "org_member" | "platform_admin";
  organization: MyOrg;
};

export type OrgMember = {
  id: string;
  user_id: string;
  role: "org_owner" | "org_member";
  email: string | null;
  full_name: string | null;
};

export function useMyOrg() {
  const { user, loading: sessionLoading } = useSession();

  const query = useQuery({
    queryKey: ["my-organization", user?.id],
    enabled: !!user?.id,
    queryFn: async (): Promise<Membership | null> => {
      const userId = user!.id;
      const result = await supabase
        .from("organization_members")
        .select(
          "role, organizations(id, name, slug, bio, logo_url, brand_palette, status, platform_fee_percent)",
        )
        .eq("user_id", userId)
        .limit(1)
        .maybeSingle();
      if (import.meta.env.DEV) {
        console.debug("[org] membership lookup", {
          userId,
          data: result.data,
          error: result.error,
        });
      }
      if (result.error) throw result.error;
      if (!result.data?.organizations) {
        console.warn("[org] membership lookup returned no organization", {
          userId,
          membership: result.data,
        });
        return null;
      }
      return {
        role: result.data.role as Membership["role"],
        organization: result.data.organizations as unknown as MyOrg,
      };
    },
  });

  return {
    membership: query.data ?? null,
    org: query.data?.organization ?? null,
    role: query.data?.role ?? null,
    isOwner: query.data?.role === "org_owner",
    error: query.error,
    loading: sessionLoading || query.isLoading,
    user,
  };
}

export type PublicOrg = Pick<MyOrg, "id" | "name" | "slug" | "bio" | "logo_url" | "brand_palette">;

export function publicOrgQueryOptions(slug: string) {
  return queryOptions({
    queryKey: ["public-organization", slug],
    staleTime: 60_000,
    queryFn: async (): Promise<PublicOrg | null> => {
      const { data, error } = await supabase.rpc("get_public_organization", { _slug: slug });
      if (error) throw error;
      const organization = data?.[0];
      if (!organization) return null;
      return {
        id: organization.id,
        name: organization.name,
        slug: organization.slug,
        bio: organization.bio,
        logo_url: organization.logo_url,
        brand_palette: normalizeBrandPalette(organization.brand_palette),
      };
    },
  });
}

export function usePublicOrg(slug: string) {
  return useQuery(publicOrgQueryOptions(slug));
}

export function useOrgMembers(orgId: string | undefined) {
  return useQuery({
    queryKey: ["organization-members", orgId],
    enabled: !!orgId,
    queryFn: async (): Promise<OrgMember[]> => {
      const { data, error } = await supabase
        .from("organization_members")
        .select("id, user_id, role, profiles(email, full_name)")
        .eq("organization_id", orgId!);
      if (error) throw error;
      return (data ?? []).map((member) => {
        const profile = Array.isArray(member.profiles) ? member.profiles[0] : member.profiles;
        return {
          id: member.id,
          user_id: member.user_id,
          role: member.role as OrgMember["role"],
          email: profile?.email ?? null,
          full_name: profile?.full_name ?? null,
        };
      });
    },
  });
}

/** Logos live in a private bucket; resolve a temporary viewable URL. */
export function useLogoUrl(path: string | null | undefined) {
  const { data } = useQuery({
    queryKey: ["logo-url", path],
    enabled: !!path,
    staleTime: 1000 * 60 * 30,
    queryFn: async () => {
      if (!path) return null;
      if (path.startsWith("http")) return path;
      const { data, error } = await supabase.storage
        .from("org-logos")
        .createSignedUrl(path, 60 * 60);
      if (error) return null;
      return data.signedUrl;
    },
  });
  return data ?? (path?.startsWith("http") ? path : null);
}

export function publicLogoUrl(path: string | null | undefined) {
  if (!path) return null;
  if (path.startsWith("http")) return path;
  const baseUrl = import.meta.env["VITE_SUPABASE_URL"];
  return `${baseUrl}/storage/v1/object/public/org-logos/${path.split("/").map(encodeURIComponent).join("/")}`;
}
