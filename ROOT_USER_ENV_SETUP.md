# Root User environment configuration

Set these variables in Render → backend service → Environment:

- `ROOT_USER_EMAIL`: email address for the initial Admin Root User.
- `ROOT_USER_PASSWORD`: strong password (at least 8 characters; use a unique password).
- `ROOT_USER_NAME`: optional display name; defaults to `AUTASIS ROOT USER`.

The root bootstrap hashes `ROOT_USER_PASSWORD` with bcrypt only when it creates
the root account for the first time. If the account already exists, its password
is preserved; changing the environment variable later does not reset it. Use the
existing account's password-reset process or a reviewed one-time reset procedure
if you need to change it.

Do not commit real credentials to GitHub or share them in chat. Configure the
actual values directly in Render. The root user's numeric `userid` is printed
in Render logs and is used for both Referral ID and Co-Referral ID for the
first public registration.
