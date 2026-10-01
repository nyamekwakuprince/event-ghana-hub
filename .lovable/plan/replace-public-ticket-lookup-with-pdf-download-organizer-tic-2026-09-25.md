# Replace public ticket lookup with PDF download + organizer ticket search

## What the code shows
- The "Find my ticket" page is `/tickets/lookup`. Links to it: confirmation page (2 places), checkout page, and the public event page.
- `lookup_ticket` is called by the lookup page **and by the confirmation page itself** (`/tickets/<code>`), which visitors open without signing in. So revoking visitor access outright would break the confirmation page.

## Decision on `lookup_ticket`
- Revoke visitor (anon) access to `lookup_ticket`; keep it for signed-in users only.
- Add a narrower visitor function `get_ticket_confirmation(code)` used only by the confirmation page: exact code match only (no email search, no browsing), returning the fields the page and PDF need (adds phone, event start/end time).
- The ticket code (random `EH-XXXXXXXX`) acts as the private key to the confirmation page, which is the same behavior as today minus the search page.

## Changes
1. **Remove public lookup**
   - Delete the `/tickets/lookup` page (the URL will show the normal not-found page).
   - Remove its links from the confirmation page, checkout page and public event page. Replace "Ticket not found / Search again" with a "Back to home" link.
2. **Download ticket (PDF)**
   - Add `jspdf` (free, runs in the browser). Reuse the existing `qrcode` package.
   - One shared helper `downloadTicketPdf(ticket)` builds the PDF: event title, venue, date/time, buyer name, email, phone (if any), tier, quantity, status, ticket code, and QR image of the code. File name `ticket-<code>.pdf`.
   - Confirmation page: replace "Find my ticket" with "Download ticket (PDF)".
3. **Organizer "Tickets" page** (`/dashboard/tickets`, new sidebar item)
   - Search box: partial, case-insensitive match on buyer name, email or phone. Plain signed-in query on the tickets table joined to event and tier; existing access rules limit results to the member's own organization.
   - Results list: buyer name, email, event, tier, ticket code, status, plus a "Download PDF" button using the same helper.

## Verification
- Visitor: register for a free event, confirm "Download ticket (PDF)" shows, download and inspect the PDF (render to image, check all fields and decode the QR).
- `/tickets/lookup` shows not-found.
- Signed in as an org member: search by partial name, email and phone finds tickets; PDF matches.
- Signed in as a member of a different org: same searches return nothing.

## Technical details
- Migration: `REVOKE EXECUTE ON FUNCTION lookup_ticket(text,text) FROM anon, public`; `GRANT ... TO authenticated`. New `get_ticket_confirmation(_ticket_code text)` SECURITY DEFINER, `search_path = public`, `WHERE ticket_code = upper(trim(_ticket_code)) LIMIT 1`, EXECUTE to anon + authenticated.
- Search query: `.from("tickets").select("..., events(title, venue, starts_at), ticket_tiers(name)").or("buyer_name.ilike.%q%,buyer_email.ilike.%q%,buyer_phone.ilike.%q%")` with the search term escaped for `,()%`; limit 50.
- Shared helper in `src/lib/ticket-pdf.ts`, dynamically importing `jspdf` on click to keep pages light.
