import { Link } from "@tanstack/react-router";
import { Ticket } from "lucide-react";

export function Brand({ to = "/" }: { to?: string }) {
  return (
    <Link to={to} className="inline-flex items-center gap-2">
      <span className="flex size-9 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-soft">
        <Ticket className="size-5" />
      </span>
      <span className="font-display text-lg font-semibold tracking-tight">EventHub</span>
    </Link>
  );
}
