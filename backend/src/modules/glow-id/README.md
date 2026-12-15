# GlowID

A person's public, shareable, **immutable** identifier.

- Generated here (`glow-id.generator.ts`): 10 characters from a look-alike-free
  alphabet via `crypto.randomInt`; the database unique index settles collisions and
  `ensureGlowId` retries with a new value.
- Created together with the profile (`users.service.provisionIdentity`), never
  alone. Immutability: trigger `glow_ids_protect` (and no UPDATE/DELETE grant for
  the runtime role).
- `GET /api/v1/glow-id/me` (Client/Professional) and public
  `GET /api/v1/glow-id/{identifier}`, which resolves to the owner's public profile
  only if it is published and the account is active; otherwise 404.
- URLs come from `BETTER_AUTH_URL` (`server/urls.ts`): `/glowid/<id>`.
