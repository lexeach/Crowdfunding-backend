# Registration payment + database root fix (31 Dec 2026)

## What changed
- Startup database configuration now creates `registration_payment_requests` when absent and normalizes its `userid`, `request_id`, and `transaction_reference` columns to `utf8mb4_unicode_ci`.
- Manual payment submission checks an existing transaction reference before insert.
- Manual payment request IDs now use a dedicated cryptographically random `REG-...` identifier instead of the generic timestamp/random `trx_id()` helper.
- `ER_DUP_ENTRY` is no longer automatically reported as a duplicate transaction reference. Only the named transaction-reference unique-key collision gets that message; other duplicate collisions get a separate response and detailed server log.
- Failed submissions remove the uploaded proof file and roll back only when a transaction has actually started.
- Authentication/profile response safely handles an empty `system_settings` result instead of throwing on `passed_perc`.
- Company-bank migration uses nullable DATETIME for `created_at`, avoiding the legacy MySQL `Invalid default value for created_at` error.

## Deployment
1. Back up the live database.
2. Deploy this ZIP to the existing Render backend service (same repository/branch workflow).
3. Confirm startup logs include `[DB CONFIG] Required settings, company_bank, registration payment requests, withdrawal_request and admin route verified.`
4. Confirm Render persistent disk is mounted at `/opt/render/project/src/private_uploads`; payment proofs are stored there.
5. Test with a new unique UTR/reference and proof. Then verify the request in Admin > Registration Payments, open the proof, and test approval/rejection.

## Important
- Existing payment requests and users are not deleted or reset.
- Do not insert a fake payment request manually. A request should be created by the authenticated user submission API.
- If a request fails, inspect Render logs for `Manual registration payment error` and its SQL error details.
- This source has been syntax-checked, but it has not been connected to the live database or deployed to Render from this environment.
