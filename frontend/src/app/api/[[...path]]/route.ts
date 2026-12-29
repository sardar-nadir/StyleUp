import { apiErrorResponse } from "@/lib/api-error-response";

function notFound() {
  return apiErrorResponse(404, "NOT_FOUND", "Resource not found");
}

export {
  notFound as DELETE,
  notFound as GET,
  notFound as OPTIONS,
  notFound as PATCH,
  notFound as POST,
  notFound as PUT,
};
