ALTER TABLE bookings ADD COLUMN quote_required INTEGER NOT NULL DEFAULT 0 CHECK (quote_required IN (0, 1));
--> statement-breakpoint
ALTER TABLE bookings ADD COLUMN quote_cents INTEGER CHECK (quote_cents > 0);
--> statement-breakpoint
ALTER TABLE bookings ADD COLUMN quote_status TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE bookings ADD COLUMN quote_attempt_at INTEGER;
