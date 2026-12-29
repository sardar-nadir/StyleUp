import { createRouteHandler } from "@/server/http/route-handler";
import { NotFoundError } from "@/shared/errors";

const notFound = createRouteHandler<{ path: string[] }>(() => {
  throw new NotFoundError();
});

export {
  notFound as DELETE,
  notFound as GET,
  notFound as OPTIONS,
  notFound as PATCH,
  notFound as POST,
  notFound as PUT,
};
