# Auth

Better Auth configuration and the guards the rest of the app uses. Full description:
[docs/authentication.md](../../../docs/authentication.md).

- `auth.ts`: `createAuthOptions` (pure; tests build instances from it), `getAuth()`,
  `createAuthServices()`. Cookies, email flows, Google, account linking, rate limits.
- `auth-hooks.ts`: strict registration body, password policy, role assignment,
  forced `revokeOtherSessions`, audit trail. `auth-services.ts` is the seam to the
  rest of the app (fakes in tests).
- `permissions.ts`: the role to permission matrix. `authorization.ts` and
  `session.ts`: `requireUser`, `requireVerifiedUser`, `requireRole`,
  `requirePermission`, `assertOwnership`, optional `getSessionUser`.
- `account-lifecycle.service.ts`: `disableAccount` / `reactivateAccount`
  (transactional, audited, idempotent). **No public endpoint**; Phase 06 calls it.
- `password-policy.ts`, `auth-emails.ts`, `roles.ts`, `account-status.ts`.

Never accept `role` from a request; never add an endpoint that changes one.
