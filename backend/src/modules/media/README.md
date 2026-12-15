# Media

Phase 04A owns image authorization, verification, retrieval and cleanup.
Verified Professionals upload portfolio images. Verified Clients upload
private appointment-reference assets. Later phases attach those assets to
Looks and bookings.

The staging and canonical keys are separate. Only the canonical object is
readable and only after verification. The private R2 bucket has no public
delivery origin. PostgreSQL reservations cover both objects. Reviews of live
usage should compare the monthly `media_usage_counters` ledger with R2 billing.

See [frontend integration](../../../docs/frontend-integration.md#image-uploads-phase-04a)
for the API and [security](../../../docs/security.md#phase-04a-media-controls)
for deployment and cleanup.
