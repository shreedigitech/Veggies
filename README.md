# FreshVeggies V7 — Supabase Realtime

This release replaces the Firebase Realtime Database/Auth layer with **Supabase Auth + PostgreSQL + Supabase Realtime**.

## Included

- Customer anonymous authentication through Supabase.
- Manager email/password authentication.
- Manager authorization through `public.admins`.
- Customer orders stored in `public.orders`.
- Customer profile stored in `public.profiles`.
- PostgreSQL Row Level Security (RLS).
- Live customer order-status updates.
- Live manager order board updates.
- Server-side order validation trigger:
  - product names/prices
  - quantities
  - subtotal
  - ₹30 delivery below ₹500
  - free delivery at ₹500+
  - COD disabled at ₹500+
  - Buldhana-only delivery
  - customer cannot create an already-verified payment.
- LocalStorage backup for basket/profile/orders.
- HTML escaping for user-controlled data.
- No Supabase service-role key in the website.

## 1. Supabase Authentication

Open Supabase Dashboard → Authentication → Providers.

Enable:

1. **Anonymous Sign-Ins**
2. **Email** provider

Create the manager account using Email/Password.

## 2. Create database

Open Supabase Dashboard → SQL Editor and run:

`supabase-schema.sql`

The SQL creates:

- `admins`
- `profiles`
- `products`
- `orders`
- RLS policies
- validation trigger
- `is_admin()` security-definer function
- Realtime publication for `orders`

## 3. Authorize the manager

After creating the manager in Authentication → Users, copy the user's UUID.

Run:

```sql
insert into public.admins(user_id,email)
values ('MANAGER-USER-UUID','shreedigitech.in@gmail.com');
```

Replace `MANAGER-USER-UUID` with the actual Auth user UUID.

Do not place the manager password in `config.js`.

## 4. Realtime

The SQL attempts to add `public.orders` to the `supabase_realtime` publication.

After running the SQL, verify in:

Database → Publications / Realtime

that `orders` is enabled.

The manager receives INSERT/UPDATE/DELETE events for orders.

A customer receives realtime events only for rows whose `owner_uid` equals the logged-in anonymous user's UUID.

## 5. Configuration

`config.js` contains:

- `ENABLE_BACKEND: true`
- Supabase project URL
- Supabase anon/publishable key

The browser key is intentionally present in the frontend. **The anon key is not an authorization secret. RLS is the security boundary.**

Never put any of these in frontend files:

- `service_role` key
- database password
- Razorpay secret
- webhook secret
- Firebase service account
- SMTP password

## 6. Payment security

The Razorpay browser response is treated as **payment submitted**, not payment verified.

The manager dashboard has a **Verify payment** action.

Automatic payment verification should be implemented later using a server-side Edge Function/webhook that verifies the payment-provider signature. Never trust a browser-only `paid=true` value.

## 7. Deploy

This is a static frontend and can be deployed to:

- GitHub Pages
- Netlify
- Vercel
- Cloudflare Pages
- any HTTPS static host

Use HTTPS in production.

## Project structure

```text
FreshVeggies-Supabase-Realtime/
├── index.html
├── admin.html
├── config.js
├── supabase-schema.sql
├── css/
│   ├── site.css
│   └── admin.css
├── js/
│   ├── site.js
│   ├── admin.js
│   └── supabase-sync.js
└── README.md
```

## Important

The frontend catalog is currently duplicated in `site.js` and seeded in `products`.

For a larger production system, move the entire catalog/admin product management to Supabase and load active products from `public.products`. The database trigger already makes the database prices authoritative for order validation.
