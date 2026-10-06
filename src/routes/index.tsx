import { createFileRoute, Link } from "@tanstack/react-router";
import {
  ArrowRight,
  BadgeCheck,
  Building2,
  CreditCard,
  Globe,
  ShieldCheck,
  Users,
} from "lucide-react";

import { Brand } from "@/components/brand";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "EventHub — Branded event ticketing for organizers in Ghana" },
      {
        name: "description",
        content:
          "Run your events on your own branded ticketing site. Team accounts, ticket management and Paystack payouts built for Ghanaian organizers.",
      },
      { property: "og:title", content: "EventHub — Branded event ticketing in Ghana" },
      {
        property: "og:description",
        content:
          "Your own branded ticketing site, team accounts and payouts — built for event organizers in Ghana.",
      },
    ],
  }),
  component: Landing,
});

const features = [
  {
    icon: Globe,
    title: "Your own branded site",
    body: "Every organizer gets a dedicated page with their logo, colours and story — not a generic listing.",
  },
  {
    icon: Users,
    title: "Team accounts",
    body: "Invite your team by email. Owners manage everything, members handle the day-to-day.",
  },
  {
    icon: CreditCard,
    title: "Paystack payouts",
    body: "Sales settle straight into your own Paystack subaccount, with a clear platform fee.",
  },
  {
    icon: ShieldCheck,
    title: "Invite-only access",
    body: "No open signups. Accounts exist only for people you deliberately invite.",
  },
];

function Landing() {
  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-40 border-b border-border/60 bg-background/80 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <Brand />
          <Button asChild size="sm">
            <Link to="/login">Sign in</Link>
          </Button>
        </div>
      </header>

      <main>
        <section className="hero-gradient">
          <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-24">
            <Badge variant="secondary" className="mb-5 rounded-full px-3 py-1">
              Built in Ghana, for Ghanaian organizers
            </Badge>
            <h1 className="max-w-3xl text-4xl leading-tight font-bold sm:text-6xl">
              Sell tickets from a site that looks like{" "}
              <span className="text-gradient-brand">your brand</span>.
            </h1>
            <p className="mt-5 max-w-xl text-base text-muted-foreground sm:text-lg">
              EventHub gives concert promoters, conference hosts and church event teams their own
              ticketing home — with the team accounts, controls and payouts to run it properly.
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <Button asChild size="lg">
                <a href="mailto:hello@eventhub.gh?subject=EventHub%20organizer%20access">
                  Request organizer access
                  <ArrowRight className="size-4" />
                </a>
              </Button>
              <Button asChild size="lg" variant="outline">
                <Link to="/login">I have an account</Link>
              </Button>
            </div>
            <p className="mt-4 text-sm text-muted-foreground">
              Access is invite-only while we onboard our first organizers.
            </p>
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-4 pb-20 sm:px-6">
          <div className="grid gap-4 sm:grid-cols-2">
            {features.map((f) => (
              <div key={f.title} className="surface-card p-6">
                <span className="mb-4 inline-flex size-10 items-center justify-center rounded-lg bg-secondary text-secondary-foreground">
                  <f.icon className="size-5" />
                </span>
                <h3 className="text-lg font-semibold">{f.title}</h3>
                <p className="mt-2 text-sm text-muted-foreground">{f.body}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="border-y border-border/60 bg-secondary/40">
          <div className="mx-auto grid max-w-6xl gap-8 px-4 py-14 sm:grid-cols-3 sm:px-6">
            {[
              {
                icon: Building2,
                title: "1. We create your organization",
                body: "You tell us your brand, we set up your space.",
              },
              {
                icon: BadgeCheck,
                title: "2. You accept your invite",
                body: "A one-time link creates your owner account.",
              },
              {
                icon: Users,
                title: "3. You bring your team",
                body: "Add the people who run your events with you.",
              },
            ].map((s) => (
              <div key={s.title}>
                <s.icon className="size-5 text-primary" />
                <h3 className="mt-3 text-base font-semibold">{s.title}</h3>
                <p className="mt-1 text-sm text-muted-foreground">{s.body}</p>
              </div>
            ))}
          </div>
        </section>
      </main>

      <footer className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-10 text-sm text-muted-foreground sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <Brand />
        <p>© {new Date().getFullYear()} EventHub. Accra, Ghana.</p>
      </footer>
    </div>
  );
}
