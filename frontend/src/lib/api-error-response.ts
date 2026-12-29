export function apiErrorResponse(
  status: number,
  code: string,
  message: string,
  details?: { path: string; message: string }[],
): Response {
  const requestId = crypto.randomUUID();
  return Response.json(
    { error: { code, message, requestId, ...(details && { details }) } },
    {
      status,
      headers: { "Cache-Control": "no-store", "X-Request-Id": requestId },
    },
  );
}
