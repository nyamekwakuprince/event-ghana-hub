# EventHub Ghana

Build "EventHub", a multi-tenant SaaS event ticketing platform for event organizers in Ghana. Each organizer ("organization") gets its own branded website, team accounts, and event/ticket management. This is Phase 1 only: the foundation. 1. Enable the backend and email/password auth. 2. Tables: organizations (id, name, slug unique, logo_url, brand_color, bio, paystack_subaccount_code, platform_fee_percent default 7, fee_mode default 'included', status), profiles, user_roles (roles: platform_admin, org_owner, org_member), organization_members (organization_id, user_id, role), invites (token, organization_id, email, role, expires_at, used_at). 3. Store roles in a separate user_roles table with a security-definer has_role function. Never put roles on the profile. 4. Row-level security on every table: users only see data of organizations they belong to; platform_admin sees everything. 5. No public signup. Accounts are created only through invite links. 6. Pages: a simple landing page for EventHub aimed at organizers, /login, /invite/:token (accept invite, create account, join the organization), and /admin (platform_admin only) where I can create an organization and generate a one-time invite link for its owner, and see a list of all organizations. 7. Give me the SQL to promote my own account to platform_admin after I sign up. Design: clean, modern, mobile-first, with a consistent design system.

This project was built with [Lovable](https://lovable.dev).

**Live app**: https://event-ghana-hub.lovable.app

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/4b3b02c5-d365-478e-bcdb-bd20e7a91904).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```

## Paystack checkout

Paid checkout uses Supabase Edge Functions. Apply the database migrations, set
the production/test Paystack secret and the public application origin as
Supabase function secrets, then deploy `initialize-payment`, `verify-payment`,
`ticket-confirmation`, and `paystack-webhook`. For example:

```sh
supabase secrets set PAYSTACK_SECRET_KEY=<paystack-test-or-live-secret> APP_BASE_URL=https://your-app.example
supabase functions deploy initialize-payment
supabase functions deploy verify-payment
supabase functions deploy ticket-confirmation
supabase functions deploy paystack-webhook
```

Configure the Paystack webhook URL as
`https://<project-ref>.supabase.co/functions/v1/paystack-webhook`. The
platform-admin-only organization management page accepts each organization's
Paystack subaccount code. Never put the Paystack secret in client-side
environment variables or commit it to the repository.
