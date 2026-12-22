# Waitlist

Two-sided waitlist (`world_waitlist`): an entry is (user, world, participant type).

- `POST /api/v1/worlds/{slug}/waitlist`, `DELETE` the same path, `GET /api/v1/waitlist/me`.
- Permission `waitlist.manage` (Client, Professional); writes need a verified email and a
  complete identity. The side is derived from the role (`CLIENT` -> client,
  `PROFESSIONAL` -> professional); the request carries nothing about it.
- Joining requires `waitlist_enabled` on the world. Withdrawing never does.
- Idempotent under concurrency: `INSERT ... ON CONFLICT DO NOTHING` on
  `world_waitlist_identity_key`, never check-then-insert. 201 once, 200 afterwards.
- Ownership: every statement is scoped to the session's user id.
- `notifiedAt` is for a later launch-notification job.

The public landing waitlist stores normalized emails per World in
`world_waitlist_emails`. Guests submit through `POST /api/v1/worlds/{slug}/waitlist/email`.
A duplicate is acknowledged with the same response as a first signup. The
email list is available to verified administrators through
`GET /api/v1/admin/waitlist` and the frontend account area.
