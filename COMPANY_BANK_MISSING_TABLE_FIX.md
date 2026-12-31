# company_bank missing-table fix

- Authentication now returns `company_banks: []` when the optional `company_bank` table is absent, rather than failing the OTP/authentication flow.
- Other database errors are still surfaced; they are not silently suppressed.
- To enable company bank details, run `migrations/20261231_company_bank.sql` in the application's MySQL database. The migration creates an empty table and does not insert bank account or PAN details. Add verified company bank details through the authorized admin workflow.
