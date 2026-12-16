# Raaf’s Cuts

The Next.js App Router renders the customer site and owner dashboard. The Sites Worker serves the static export and handles appointment requests, owner authorization and the D1 database.

Use Node.js 24 or later for the local SQLite preview.

```sh
npm ci
npm run build
npm run preview
```

Open <http://127.0.0.1:4173> and visit <http://127.0.0.1:4173/owner> for the dashboard. The preview simulates owner sign-in, runs the SQL migrations against SQLite in `.local/`, and leaves SMS disabled.

## Hosting configuration

- Apply every migration in `drizzle/` to the D1 database bound as `DB`.
- Set the `OWNER_EMAIL` runtime secret to the email on Raaf’s ChatGPT account. The hosted dashboard uses the Sites sign-in gateway.
- Set the `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM`, and `BOOKING_ALERT_PHONE` runtime values to enable booking texts. Use an SMS-capable Twilio sender and international format for both phone settings, for example `+17809019095` for Raaf’s alerts. Keep the credentials in the host’s secret settings.
- Verify an owner alert, customer quote and appointment confirmation after configuring Twilio. The dashboard shows when the provider accepts a message for sending and when a send fails, so Raaf can follow up by phone.

Customers request a quote with a service, location and phone number. In the dashboard, Raaf can text an opted-in customer or call and record the quote. After the customer agrees, Raaf records the exact visit address and time. Booking hours and service lengths are in `lib/business.js`. Start times are spaced 30 minutes apart in the Edmonton time zone. Only confirmed visits reserve time. The request endpoint accepts five submissions per Cloudflare client IP per 30-minute window and checks a honeypot field.
