# Audit

Append-only security and administrative trail (`audit_logs`). A database trigger
rejects UPDATE, DELETE and TRUNCATE, and the runtime role has SELECT and INSERT only.

- `recordAudit(tx, event)`: for state changes; pass the transaction so the audit
  row commits or rolls back with the change.
- `recordAuditBestEffort(event)`: for observational events (sign-in); a failed write
  is logged and never blocks the user.
- Actions are `noun.verb` (`account.registered`, `account.onboarded`,
  `account.disabled`, `account.reactivated`, `auth.signed_in`, `auth.email_verified`,
  `auth.password_changed`, `auth.password_reset`, `session.revoked`).
- Metadata is a small object of non-sensitive facts: never passwords, tokens,
  emails, cookies or free text (a test scans the rows for these).

A user with audit entries cannot be deleted (actor FK is RESTRICT); disable the
account instead. There is no read API yet (Phase 06).
