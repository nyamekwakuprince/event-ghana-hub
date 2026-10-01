# Phase 5: Ticket registration (database)

## What the live database shows
- `tickets` still has the old layout: order_id, tier_id, code, status (old `ticket_status`: issued/void), created_at.
- `ticket_tiers` has no capacity or quantity_sold yet.
- `orders`, `order_items` and `tickets` are all empty (0 rows). The copy-over step is still included, but it will not move any rows today.
- The app's generated types already expect the new layout, so the app will line up once this runs.

## What will change
1. **New status types** (new names, so the old `ticket_status` stays as it is):
   - `registration_status`: valid, used, cancelled
   - `ticket_payment_status`: free, pending, paid
2. **Tickets table** gets new columns: event_id, ticket_tier_id, buyer_name, buyer_email, buyer_phone, quantity (default 1, at least 1), ticket_code (unique), payment_status, registration status.
3. **Copy-over from old orders:** fill event_id, ticket_tier_id, buyer_email (from the order), payment_status (paid order becomes paid, otherwise pending), ticket_code (from the old code). The old status maps like this: issued becomes valid, void becomes cancelled. Old columns (order_id, tier_id, code, old status) become optional and stay in place for now. Nothing is dropped.
4. **Ticket tiers:** add `capacity` (optional; if empty, it falls back to quantity) and `quantity_sold` (default 0). quantity_sold is filled in from existing tickets that aren't cancelled.
5. **Duplicate guard:** a unique index on event plus lowercased email for tickets that aren't cancelled.
6. **`register_for_event(...)`** (runs with elevated rights, callable by visitors and signed-in users):
   - checks the email, name and a quantity from 1 to 10
   - checks the event is published, not deleted, and belongs to an active organization
   - checks the tier belongs to that event and falls inside its sales window
   - blocks a second registration for the same event and email
   - locks the tier row, checks remaining capacity, and increases quantity_sold, all in one step so two buyers can't grab the last spot
   - makes a random ticket code (for example `EH-XXXXXXXX`); free tiers are marked free, paid tiers pending
   - returns the new ticket row
7. **`lookup_ticket(code, email optional)`**: returns one ticket's public details plus the event title, slug, venue and tier name. It returns only an exact code match, so there's no way to browse tickets.
8. **Access rules on tickets:**
   - Remove all direct write access: no visitor or signed-in user can add, change or delete tickets directly.
   - Organization members and platform admins can view tickets for their own organization's events (checked through the event).
   - Visitors can't read the tickets table at all. They can only use the two functions above.
   - The old rule based on orders is replaced.

## Technical details
- One migration. Every piece is written so it can run again safely (`IF NOT EXISTS`, `DO` blocks for the new types).
- The table is created with `REVOKE INSERT, UPDATE, DELETE ON tickets FROM anon, authenticated`, `GRANT SELECT ... TO authenticated`, and `GRANT ALL ... TO service_role`.
- `EXECUTE` on register_for_event and lookup_ticket is granted to anon and authenticated, with `SET search_path = public`.
- Indexes on tickets(event_id) and tickets(ticket_tier_id).
- After the migration: check the security warnings and fix any this migration causes. Then check that the existing registration, ticket, checkout and lookup pages match the new function signatures.
