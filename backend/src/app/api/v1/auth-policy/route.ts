import { getPublicAuthPolicy } from "@/modules/auth/email-verification-policy";
import { ok } from "@/server/http/responses";
import { createRouteHandler } from "@/server/http/route-handler";

export const GET = createRouteHandler(() => ok(getPublicAuthPolicy()));
