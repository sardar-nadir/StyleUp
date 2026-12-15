/** Response envelope shared by the API and its (future) browser clients. */
import type { ErrorCode, ErrorDetail } from "../errors";

/** Cursor pagination metadata. `nextCursor` is null on the last page. */
export interface PageMeta {
  limit: number;
  nextCursor: string | null;
}

export interface ApiSuccess<T> {
  data: T;
  meta?: PageMeta;
}

export interface ApiFailure {
  error: {
    code: ErrorCode;
    message: string;
    requestId: string;
    details?: ErrorDetail[];
  };
}

export type ApiResponse<T> = ApiSuccess<T> | ApiFailure;
