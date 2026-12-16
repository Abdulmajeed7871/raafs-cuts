# Raaf’s Cuts

The Next.js App Router renders the customer site and owner dashboard. The Sites Worker serves the static export and handles appointment requests, owner authorization and the D1 database.

Use Node.js 24 or later for the local SQLite preview.

```sh
npm ci
npm run build
npm run preview
```

Open <http://127.0.0.1:4173>. The local owner link simulates sign-in and uses a SQLite file in `.local/`. Use test data in the local preview. The hosted dashboard uses Sites sign-in and matches the account email against the `OWNER_EMAIL` runtime secret.
