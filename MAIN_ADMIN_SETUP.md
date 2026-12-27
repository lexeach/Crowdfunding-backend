# Automatic Main Admin deployment setup

The Main Admin is bootstrapped automatically during backend startup. Render Shell is NOT required.

## Required Render Environment Variables

In Render > Backend Web Service > Environment, add:

- `MAIN_ADMIN_NAME` = display name for the first Main Admin
- `MAIN_ADMIN_EMAIL` = unique admin email
- `MAIN_ADMIN_PASSWORD` = strong password (minimum 8 characters, uppercase, lowercase, number and special character)

Do not put these credentials in GitHub, frontend environment variables, source files, or chat.

## Startup behavior

1. Backend waits for a successful MySQL connection.
2. It runs the Main Admin bootstrap before opening the API port.
3. If the configured email is not present, it creates the account with:
   - `admin_role = 'Admin'`
   - `status = '1'` (this application's active status; not boolean true)
   - `block = 0`, `attempt = 0`
   - bcrypt-hashed password
4. It grants every current `file_routes` entry in `routes_admin`, without duplicating existing grants.
5. If the same Main Admin already exists, it enforces `status = '1'` and adds any missing route permissions. It preserves the existing password and does not reset login lockout fields on every restart.
6. If the email belongs to a non-Main-Admin account, or database/bootstrap fails, startup stops and logs the reason rather than silently starting without the configured Main Admin.

If all three MAIN_ADMIN variables are absent, bootstrap is skipped with a warning and the API starts. If only some are set, startup fails with a clear configuration error.

## Login

After deployment, Render logs show the generated Admin ID and email. Login with that Admin ID and the password entered in `MAIN_ADMIN_PASSWORD`.
