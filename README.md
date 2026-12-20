# FreshVeggies V7 — Multi-Farmer Marketplace

## What this version adds
- Multi-farmer marketplace model: farmer identity comes from the seller account that submits each product.
- Farmer registration/sign-in page: `farmer.html`.
- Farmer applications are private until an administrator reviews them.
- Admin can approve/reject farmer applications.
- Approved farmers can submit product listings; listings remain private until admin approval.
- Approved products are published at `/products` and appear in the customer shop in realtime.
- Customer cart stores product ID and farmer UID/name, allowing orders to be grouped by seller.
- Admin can confirm customer identity and independently verify payment/collected COD before dispatch.
- Dispatch/delivery status changes are blocked in the admin UI until name and payment are verified.
- Admin can create per-farmer payable settlement records after an order is marked delivered.
- Farmers can see their settlement records in the farmer dashboard.
- Green farm-inspired visual theme.
- Delivery areas: Buldhana and Chikhli; no PIN/postal-code field.
- Indian mobile input accepts 10-digit numbers and normalizes to +91.
- ₹500+ orders require online payment; below ₹500 can use COD or online payment.
- Basket can be saved locally on the same device.

## Important deployment steps
1. Enable Firebase Authentication → Anonymous and Email/Password.
2. Keep the existing Firebase Web configuration in `config.js` for the same project.
3. In Firebase Realtime Database, paste `firebase-rules.json` and publish.
4. Ensure the admin account UID has `/admins/ADMIN_UID = true`.
5. Upload the entire folder contents to the GitHub Pages repository root (not the ZIP as a single file). For `https://shreedigitech.github.io/Veggies/`, place `index.html`, `farmer.html`, `admin.html`, `config.js`, `css/` and `js/` directly in the `Veggies` repository root.
6. The customer site is `index.html`; farmer registration is `farmer.html`; admin is `admin.html`.

## Farmer workflow
1. Farmer opens `farmer.html`, creates an email/password account and submits farm details.
2. Application appears in Admin → Farmer applications.
3. Admin verifies the seller off-platform and approves the UID.
4. Farmer can then submit products with name, category, price, unit, quantity, image URL and description.
5. Admin reviews and publishes each product.
6. Published product shows the actual submitting farmer's name and farm name.
7. After delivery, admin creates settlement records. Farmer sees them in the dashboard.

## Payments and settlements — important limitations
- This ZIP does not include a trusted payment backend, Razorpay order-creation endpoint, payment webhook, or automatic bank/UPI payout integration.
- Online checkout uses a UPI intent only when `payment.upiId` is configured. The customer confirmation is **not proof of payment**. Admin must independently verify the transaction in the merchant account before setting payment to verified.
- Add your real FreshVeggies merchant UPI ID to `config.js` only after verifying it belongs to the business.
- For secure automatic payment verification and marketplace split payouts, integrate a provider product that supports marketplace/vendor settlements through a trusted server/Cloud Function and verified webhooks. Never trust a browser-side paid flag.
- Admin settlement records are a ledger, not an automatic transfer. Admin must transfer funds through the approved business payout channel and only then click “Mark transfer paid”.
- No commission has been deducted in this version; the settlement amount is the listed product value per farmer. Configure a disclosed fee model before commercial launch.

## Security and production checks
- Firebase service-account credentials and payment-provider secret keys must never be placed in this frontend repository.
- Firebase rules deny customer writes to published products, farmer approvals and settlements.
- Customers can create orders only for their authenticated UID; admin has order-management access.
- Customer order totals and item prices are still submitted by the browser. For a production marketplace, move order creation, price/stock validation, inventory reservation, payment verification and payout calculation to Cloud Functions or another trusted backend before accepting real money.
- Admin status controls enforce payment/name checks in the UI, but production authorization must also enforce the same state transitions server-side or through carefully validated database rules.
- Farmer identity documents and bank account numbers are not collected in this demo. Verify seller identity and payout details through a secure, access-controlled KYC process.

## Existing Firebase project
This package retains the Firebase web configuration for project `fresh-45131`. Confirm that this is still your intended project before deploying.


## V7.1 updates
- Farmer and admin email/password login plus Google sign-in buttons.
- Show/hide password controls.
- Farmer and product photo upload from gallery or mobile camera (Firebase Storage).
- Admin-only demo catalogue seed button creates a clearly labelled sample farmer and five sample products.
- Homepage leads with the product catalogue and includes interactive farm-animal cards.
- SEO metadata, responsive animal/product layouts, lazy product images and reduced-motion support.

### Firebase Console setup required
1. Authentication → Sign-in method: enable **Email/Password** and **Google**.
2. Authentication → Settings → Authorized domains: add your GitHub Pages domain (`shreedigitech.github.io`).
3. Realtime Database → Rules: publish `firebase-rules.json`.
4. Storage → Rules: publish `storage.rules`.
5. For Google admin access, sign in once with the intended Google account, obtain its UID from Firebase Authentication → Users, then add `/admins/GOOGLE_UID = true` in Realtime Database. Only authorized UIDs can enter the admin dashboard.
6. Sign in as admin and use **Create demo farmer + 5 products** once. The demo listing is sample content and must be replaced with real farmer consent, identity and current availability before accepting orders.

Google sign-in requires the Firebase project configuration to be valid and the domain authorized. Photo uploads require Firebase Storage to be enabled and billed/configured for the project.
