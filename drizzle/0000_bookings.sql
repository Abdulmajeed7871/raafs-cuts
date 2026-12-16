CREATE TABLE bookings (
  id TEXT PRIMARY KEY,
  service TEXT NOT NULL,
  price INTEGER NOT NULL,
  preferred_date TEXT NOT NULL,
  preferred_window TEXT NOT NULL,
  customer_name TEXT NOT NULL,
  phone TEXT NOT NULL,
  address TEXT NOT NULL,
  notes TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'Requested' CHECK (status IN ('Requested', 'Confirmed', 'Completed', 'Cancelled')),
  scheduled_at TEXT,
  completed_service TEXT,
  completed_at TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
--> statement-breakpoint
CREATE UNIQUE INDEX bookings_confirmed_time ON bookings (scheduled_at) WHERE status = 'Confirmed';
