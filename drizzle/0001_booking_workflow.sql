ALTER TABLE bookings ADD COLUMN owner_note TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE bookings ADD COLUMN owner_sms TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE bookings ADD COLUMN confirmation_sms TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE bookings ADD COLUMN revision INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE bookings ADD COLUMN sms_consent INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE bookings ADD COLUMN duration_minutes INTEGER NOT NULL DEFAULT 45 CHECK (duration_minutes > 0);
--> statement-breakpoint
UPDATE bookings SET duration_minutes = CASE service WHEN 'haircut-beard' THEN 60 WHEN 'beard' THEN 30 ELSE 45 END;
--> statement-breakpoint
CREATE TABLE booking_limits (
  client_key TEXT NOT NULL,
  window_start INTEGER NOT NULL,
  count INTEGER NOT NULL,
  PRIMARY KEY (client_key, window_start)
);
--> statement-breakpoint
CREATE INDEX booking_limits_window ON booking_limits (window_start);
--> statement-breakpoint
CREATE VIEW confirmed_visits AS
SELECT id, scheduled_at AS starts_at,
  strftime('%Y-%m-%dT%H:%M', scheduled_at, '+' || duration_minutes || ' minutes') AS ends_at
FROM bookings WHERE status = 'Confirmed';
--> statement-breakpoint
CREATE TRIGGER booking_no_overlap_on_confirm
BEFORE UPDATE OF scheduled_at, status, duration_minutes ON bookings
WHEN NEW.status = 'Confirmed'
  AND (OLD.status <> 'Confirmed' OR NEW.scheduled_at IS NOT OLD.scheduled_at OR NEW.duration_minutes <> OLD.duration_minutes)
  AND EXISTS (
    SELECT 1 FROM confirmed_visits
    WHERE id <> NEW.id AND ends_at > NEW.scheduled_at
      AND starts_at < strftime('%Y-%m-%dT%H:%M', NEW.scheduled_at, '+' || NEW.duration_minutes || ' minutes')
  )
BEGIN
  SELECT RAISE(ABORT, 'booking_overlap');
END;
--> statement-breakpoint
CREATE TRIGGER booking_no_overlap_on_insert
BEFORE INSERT ON bookings
WHEN NEW.status = 'Confirmed' AND EXISTS (
  SELECT 1 FROM confirmed_visits
  WHERE ends_at > NEW.scheduled_at
    AND starts_at < strftime('%Y-%m-%dT%H:%M', NEW.scheduled_at, '+' || NEW.duration_minutes || ' minutes')
)
BEGIN
  SELECT RAISE(ABORT, 'booking_overlap');
END;
