# Users

The signed-in user's own account (not credentials or sessions, which belong to
`auth`).

- `GET /api/v1/users/me`: name, email, verification, role, GlowID and share link,
  and `onboarding.accountTypeRequired` (true for a social sign-in with no type yet).
  Also repairs an interrupted identity for password accounts.
- `PATCH /api/v1/users/me`: `name` only (strict body; `role`, `status`, `email` and
  `emailVerified` are rejected). Needs a verified email.
- `POST /api/v1/users/me/onboarding`: one-time Client/Professional choice for a
  social sign-in. Refuses accounts that already have an identity or a password,
  and ADMIN. Row-locked; audited as `account.onboarded`.

`provisionIdentity` creates the GlowID and role profile in one idempotent
transaction (used by registration and by the lazy repair). DTOs expose no
internal ids.
