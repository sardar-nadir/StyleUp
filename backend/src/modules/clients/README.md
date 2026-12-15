# Clients

Basic Client profile (`client_profiles`). Private by default (`isPublic: false`).

- `GET/PATCH /api/v1/clients/me`: `displayName`, `bio`, `city`, `isPublic`.
  PATCH needs a verified email; the body is strict (no `userId`, `glowId`, `role`).
- `history` is a prepared structure (`{ available: false, items: [] }`). Haircut and
  service history arrives with bookings; it is private to the client and nothing is
  fabricated.
- Public view (via `/glow-id/{id}`): an explicit allowlist (`type`, `glowId`,
  `displayName`, `bio`, `city`, `shareUrl`), only when `isPublic` and active.
