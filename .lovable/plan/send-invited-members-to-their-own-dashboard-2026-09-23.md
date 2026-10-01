# Send invited members to their own dashboard

Today, accepting an invite sends everyone to the platform admin page, which only platform admins can use. Invited organizers should land on their own organization's dashboard instead.

## What changes

1. **New organization dashboard page** at `/dashboard` (sign-in required):
   - Welcome header with the person's name and their organization's name, logo and brand colour.
   - Their role in the organization (owner or team member).
   - A short "you're all set" message with placeholders for events and tickets coming in the next phase.
   - Sign-out button, consistent with the existing design system.
   - If the account belongs to no organization, show a friendly "no organization yet — ask your organizer for an invite" state.

2. **Invite acceptance** now sends people to `/dashboard` after their account is created or after joining while already signed in.

3. **Sign-in** sends people where they belong: platform admins to `/admin`, everyone else to `/dashboard`. Same rule when an already-signed-in person opens the sign-in page.

4. **Admin page protection**: non-admins who open `/admin` are sent to `/dashboard` instead of seeing an access-denied screen.

## Technical notes

- New route file `src/routes/_authenticated/dashboard.tsx`, reusing `useSession`/`useRoles` from `src/lib/auth.ts` plus a query joining `organization_members` to `organizations` for the current user.
- Add a small helper (e.g. `useHomeRoute`) or inline role check to resolve the post-auth destination once, used by `login.tsx`, `invite.$token.tsx`, and the admin guard.
- Own `head()` metadata with unique title/description and `robots: noindex`.
- No database or policy changes; existing RLS on `organization_members`/`organizations` already scopes reads to the member.
