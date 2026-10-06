import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Copy, UserMinus, UserPlus } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { useMyOrg, useOrgMembers } from "@/lib/org";
import { DashboardContent, DashboardHeader } from "./dashboard";

export const Route = createFileRoute("/_authenticated/dashboard/team")({ component: TeamPage });

function TeamPage() {
  const { org, isOwner, user } = useMyOrg();
  const { members, isLoading } = useTeamMembers(org?.id);
  const queryClient = useQueryClient();
  const [email, setEmail] = useState("");
  const [inviteLink, setInviteLink] = useState<string | null>(null);

  const invite = useMutation({
    mutationFn: async () => {
      if (!org || !user) throw new Error("Organization not found");
      const { data, error } = await supabase
        .from("invites")
        .insert({
          organization_id: org.id,
          email: email.trim().toLowerCase(),
          role: "org_member",
          invited_by: user.id,
        })
        .select("token")
        .single();
      if (error) throw error;
      return `${window.location.origin}/invite/${data.token}`;
    },
    onSuccess: (link) => {
      setInviteLink(link);
      setEmail("");
      toast.success("Member invite created");
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const remove = useMutation({
    mutationFn: async (memberId: string) => {
      const { error } = await supabase.from("organization_members").delete().eq("id", memberId);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["organization-members", org?.id] });
      toast.success("Member removed");
    },
    onError: (error: Error) => toast.error(error.message),
  });

  return (
    <>
      <DashboardHeader eyebrow="Team" title="Your team" />
      <DashboardContent>
        {isOwner && (
          <section className="surface-card p-5 sm:p-6">
            <div className="flex items-center gap-2">
              <UserPlus className="size-5 text-primary" />
              <h2 className="font-display text-lg font-semibold">Invite a team member</h2>
            </div>
            <form
              className="mt-4 flex flex-col gap-3 sm:flex-row"
              onSubmit={(event) => {
                event.preventDefault();
                invite.mutate();
              }}
            >
              <div className="min-w-0 flex-1">
                <Label htmlFor="member-email" className="sr-only">
                  Member email
                </Label>
                <Input
                  id="member-email"
                  type="email"
                  required
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder="colleague@organisation.com"
                />
              </div>
              <Button type="submit" disabled={invite.isPending}>
                {invite.isPending ? "Creating..." : "Create invite"}
              </Button>
            </form>
            {inviteLink && (
              <div className="mt-4 flex flex-col gap-2 sm:flex-row">
                <Input readOnly value={inviteLink} className="font-mono text-xs" />
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    navigator.clipboard.writeText(inviteLink);
                    toast.success("Invite link copied");
                  }}
                >
                  <Copy />
                  Copy link
                </Button>
              </div>
            )}
          </section>
        )}
        <section className="surface-card mt-6 overflow-hidden">
          <div className="border-b border-border/60 px-5 py-4">
            <h2 className="font-display text-lg font-semibold">Members</h2>
          </div>
          {isLoading && <p className="p-5 text-sm text-muted-foreground">Loading members...</p>}
          <ul className="divide-y divide-border/60">
            {members?.map((member) => (
              <li key={member.id} className="flex items-center justify-between gap-3 px-5 py-4">
                <div className="min-w-0">
                  <p className="truncate font-medium">
                    {member.full_name || member.email || "EventHub member"}
                  </p>
                  <p className="truncate text-xs text-muted-foreground">{member.email}</p>
                </div>
                <div className="flex shrink-0 items-center gap-3">
                  <Badge variant={member.role === "org_owner" ? "default" : "secondary"}>
                    {member.role === "org_owner" ? "Owner" : "Member"}
                  </Badge>
                  {isOwner && member.user_id !== user?.id && (
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label="Remove member"
                      onClick={() => remove.mutate(member.id)}
                      disabled={remove.isPending}
                    >
                      <UserMinus />
                    </Button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </section>
      </DashboardContent>
    </>
  );
}

function useTeamMembers(orgId: string | undefined) {
  const query = useOrgMembers(orgId);
  return { members: query.data, isLoading: query.isLoading };
}
