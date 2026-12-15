# Admin

Reserved. The MVP has the `ADMIN` role, `users.status` / `disabled_at` for
disabling accounts, and the `audit_logs` table. There are no admin APIs, screens
or dashboards, and none may be added unless requested.

Admins are never created through public registration. Provision them directly in
the database, out of band. Never seed default admin credentials.
