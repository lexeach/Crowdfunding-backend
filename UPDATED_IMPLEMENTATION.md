# Updated implementation notes (2026-12-27)

## Changes
- Referral bonus and co-referral bonus processing now stop at the immediate Level 1 only; no recursive upline payout.
- OTP generator returns the fixed test OTP `12345` for the current testing build. Do not use this in production; restore a random OTP before public launch.
- Registration Level 1 payment mode is controlled by `system_settings.registration_payment_mode` (`gateway` or `manual`).
- Manual payment requests store proof outside the public web directory and reference in `registration_payment_requests`; Level 1 is activated only after admin approval. Proof access is authenticated for Admin/Team roles.
- Razorpay amount is read from `levels.level=1` on the server. Payment confirmation checks captured status, currency and exact amount, and matches the pending payment link record for the logged-in user.
- Render port handling, health endpoint, environment-only DB credentials, CORS allowlist and Netlify SPA redirects are included.

## Mandatory database migration
Run `migrations/20261227_registration_payment_mode.sql` once before deploying. Back up the database first.

## Admin payment control page
The supplied React frontend contains no admin portal or admin login screens, so a small protected-by-API admin control page is included in the backend static files. After deployment, open `https://YOUR-RENDER-SERVICE.onrender.com/admin-registration-payments.html`, paste the token from the existing admin login, and choose the payment mode. It also lists manual payment proofs and provides approve/reject actions.

## Admin API
The backend endpoints are also available for integration with a separate admin interface:
- `GET /api/admin/registration-payment-settings`
- `POST /api/admin/registration-payment-settings` JSON: `{ "payment_mode": "manual"|"gateway", "bank_details": { "bank_name": "...", "account_holder": "...", "account_number": "...", "ifsc": "...", "branch": "...", "upi_id": "..." } }`
- `GET /api/admin/registration-payment-requests`
- `GET /api/admin/registration-payment-proof/:request_id` (authenticated proof stream)
- `POST /api/admin/registration-payment-approval` JSON: `{ "request_id": "...", "status": "approved"|"rejected", "comment": "..." }`
All require an Admin/Team JWT as appropriate; settings changes require Admin.

## User APIs
- `GET /api/user/registration-payment-settings`
- `POST /api/user/registration-manual-payment` multipart: `depositor_name`, `transaction_reference`, `payment_mode`, `payment_date`, `payment_proof`.
- The `/api/create-payment-link` endpoint checks that Gateway mode is selected; `/api/user/activate-level` validates the pending payment-link transaction before activation.

## Netlify
Build command: `npm run build`; publish directory: `build`.
Set `REACT_APP_API_BASE_URI` to `https://YOUR-RENDER-SERVICE.onrender.com/api` and `REACT_APP_IMG_URI` to the backend origin. `netlify.toml` contains SPA fallback redirects.

## Render
Use `render.yaml` or configure Build Command `npm ci`, Start Command `npm start`. Add all variables listed in `.env.example` and `render.yaml`. Set `FRONTEND_URL` to the exact Netlify site origin. Render supplies `PORT` automatically. The blueprint provisions a persistent disk for private payment-proof uploads; retain it when deploying so proofs survive restarts.

## Secrets
`.env` and the bundled Firebase service-account private key are intentionally excluded from the updated ZIP. Configure Firebase through `FIREBASE_SERVICE_ACCOUNT_JSON` if push notifications are required. Rotate credentials that were present in the originally supplied archives, including DB, SMTP, Razorpay and Firebase credentials.


## Registration payment queue collation fix (30 Dec 2026)
- The admin queue JOIN explicitly compares `registration_payment_requests.userid` using `utf8mb4_unicode_ci`, matching the live `user.userid` collation.
- The registration-payment migration also normalizes the request table's `userid` column to `utf8mb4_unicode_ci` for consistent future queries.
- No user/admin ID generation or login ID format was changed.
