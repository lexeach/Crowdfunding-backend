# Registration Payment Admin Fix

## Changes
- Registration payment queue now uses an explicit utf8mb4_unicode_ci comparison for `user.userid` and `registration_payment_requests.userid`, avoiding the legacy MySQL collation mismatch.
- Queue uses LEFT JOIN so a submitted request remains visible even if its user row cannot be joined.
- Startup database configuration idempotently registers `RegistrationPayments` in `file_routes` when that table exists, so it can be assigned to Team accounts. Main Admin access remains automatic through the existing frontend permission logic.
- Existing authenticated proof endpoint, approval transaction, pending-only duplicate protection, and Level 1 activation flow are preserved.

## Persistent proof storage
`render.yaml` declares a persistent disk mounted at `/opt/render/project/src/private_uploads`. Confirm that the live Render service actually has this disk attached at that exact mount path. Merely including `render.yaml` in GitHub does not attach a disk to an already-created service in every setup. Without persistent storage, proof files may be lost on redeploy/restart.

## Deploy
Deploy this backend ZIP to the existing Render service. Check startup logs for:
`[DB CONFIG] Required settings, company_bank, withdrawal_request and registration payment route verified.`
