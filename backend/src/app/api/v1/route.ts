import { ok } from "@/server/http/responses";
import { createRouteHandler } from "@/server/http/route-handler";

/**
 * Root of the versioned business API. Resource routes live beneath it
 * (/api/v1/<resource>) and are added by later phases. Contracts: docs/api-conventions.md.
 */
export const GET = createRouteHandler(() => ok({ version: "v1" }));
