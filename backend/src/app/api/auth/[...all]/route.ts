import { handleAuthRequest } from "@/server/http/auth-handler";

/**
 * Better Auth's HTTP surface. Browsers reach it through the frontend's
 * same-origin proxy (see docs/architecture.md and docs/authentication.md).
 * Better Auth performs its own origin/CSRF checks against `trustedOrigins`.
 */
export const GET = (request: Request) => handleAuthRequest(request, "GET");
export const POST = (request: Request) => handleAuthRequest(request, "POST");
