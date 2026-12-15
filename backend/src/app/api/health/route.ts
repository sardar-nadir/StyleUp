import { createRouteHandler } from "@/server/http/route-handler";
import { ok } from "@/server/http/responses";

/** Liveness only: deliberately reveals nothing about the database or config. */
export const GET = createRouteHandler(() => ok({ status: "ok" }));
