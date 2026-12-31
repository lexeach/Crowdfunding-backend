# Database / Backend Configuration Audit - 2026-12-31

## Findings from the supplied SQL dump and backend
- `system_settings` table exists but has **zero rows**. This directly explains `No fee settings found to update` and the undefined `passed_perc` authentication error.
- `system_settings.deadline_timestamp` is referenced by the backend but absent from the supplied table schema.
- `company_bank` is queried by the backend but absent from the supplied dump.
- `withdrawal_request` is queried by authentication, admin fee totals, and withdrawal routes but absent from the supplied dump.
- The supplied database is MySQL 5.5.62. The referral CTE issue in the current source is already replaced with iterative application-side queries.
- The existing OTP verification route supports fixed OTP `12345` when `OTP_TEST_MODE=true`. Keep this enabled only for testing; turn it off before production.
- `.env.example` contains placeholder SMTP values. `YOUR_SMTP_HOST` causes the observed DNS error; configure real SMTP credentials or disable email sending in a controlled way.

## What this backend patch does
- Runs an idempotent database compatibility check before accepting traffic.
- Adds missing `deadline_timestamp`, `registration_payment_mode`, and `registration_bank_details` columns if absent.
- Creates `company_bank` and `withdrawal_request` if absent.
- Inserts a baseline `system_settings` row only if the table is empty. Existing rows and user data are not overwritten.
- Makes Admin fee-data retrieval tolerate a missing withdrawal table defensively.
- Restricts fee updates to the selected latest settings row instead of updating every row.
- Avoids converting an omitted deadline value into `NaN`.

## Important before deployment
1. Take a full database backup.
2. Deploy this ZIP's contents to the backend repository's `main` branch.
3. Set `OTP_TEST_MODE=true` only while testing. Use OTP `12345`.
4. Configure valid SMTP environment variables (`host`, `mail`, `pass`) if email OTP is required. The current `YOUR_SMTP_HOST` value is a placeholder and will fail.
5. After deploy, open Admin > File Data / Settings. Review every fee and percentage and save the intended business values. The baseline settings row uses conservative schema defaults; it does not guess your intended commercial configuration.
6. Check Render logs for `[DB CONFIG] Required settings...` and confirm API startup.

## Scope / limitations
This patch does not alter existing users, passwords, referral IDs, transaction records, or existing settings values. It does not invent company bank account data. The SQL dump shows a Level 1 amount of 365 while its `amount_method` says 3650; this discrepancy is intentionally not changed. Confirm the intended registration/level pricing before changing it.
