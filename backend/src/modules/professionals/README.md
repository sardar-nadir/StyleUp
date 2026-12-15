# Professionals

Professional profiles, derived onboarding, World memberships and work locations.

- `GET/PATCH /api/v1/professionals/me`: `displayName`, `bio`, `businessName`,
  `websiteUrl` (https only), `timezone` (IANA), `isPublic`. `slug` starts as the
  GlowID and is not editable here.
- `GET /api/v1/professionals/me/onboarding` returns the checklist and current
  booking requirements. Publishing needs a display name, non-empty bio and
  verified email. Booking readiness separately checks verification, account activity,
  publication, a booking-enabled membership, an active location, an active
  service in a booking-enabled World and working hours that apply to an
  active location or to all locations. Optional `worldId`, `serviceId` and
  `locationId` scope the booking requirements to a particular combination.
- `GET/POST /api/v1/professionals/me/worlds` lists or joins the caller's
  memberships. `POST` takes `{ world }` with the World slug. Booking or content
  must be enabled. `DELETE /api/v1/professionals/me/worlds/{worldId}` leaves a
  World unless services or Looks still reference the membership.
- `GET/POST /api/v1/professionals/me/locations` lists or creates locations.
  `GET/PATCH/DELETE /api/v1/professionals/me/locations/{locationId}` reads,
  edits or deactivates the caller's location. Deactivation preserves history
  and automatically moves the primary flag when needed. A profile has at most
  ten locations including inactive rows.
- Public `GET /api/v1/professionals/{identifier}` and Professional GlowID
  lookups return published profiles of active accounts with open Worlds,
  active locations, eligible services and `booking.ready`. Street addresses, postal codes and
  coordinates appear only when the owner enables address visibility.
