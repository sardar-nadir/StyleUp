# Availability

Weekly hours and dated exceptions use the professional's IANA timezone.
Use `listRecurringRules` and `listExceptionRules` through the service to load
rules for a professional and location. A matching `unavailable` exception
takes precedence, then `available`, then weekly hours. The resolver applies
half-open bounds on the supplied local date and time. Phase 05 computes slots.

Replacements and exception changes serialize under the profile row lock.
See [Frontend integration](../../../docs/frontend-integration.md) for contracts.
