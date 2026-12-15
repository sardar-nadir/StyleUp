# Worlds

The six Beauty Worlds (`beauty_worlds`): hair, nails, makeup, skin, eyes, body.
Rows are reference data seeded by `npm run db:seed`; the capability flags are the
source of truth for what is open and are changed by operators, never by the seed.

- `GET /api/v1/worlds`, `GET /api/v1/worlds/{slug}`: public, `capabilities` read from the
  database on every request.
- `requireWorldCapability(slug, "booking" | "content" | "waitlist")` is the reusable
  check for any feature: 404 for an unknown world, 409 `CONFLICT` when the flag is off.
  Booking and Looks will call it; nothing hardcodes a world.

Professionals join worlds through `professional_worlds` (a later phase). Services and
Looks carry a `world_id` and a composite foreign key to that membership.
