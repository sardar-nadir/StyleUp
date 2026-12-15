/**
 * Application errors. `publicMessage` and `details` are sent to clients;
 * `cause` and `internalMessage` stay in server logs.
 */
export type ErrorCode =
  | "BAD_REQUEST"
  | "VALIDATION_ERROR"
  | "UNAUTHORIZED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "CONFLICT"
  | "PAYLOAD_TOO_LARGE"
  | "UNSUPPORTED_MEDIA_TYPE"
  | "RATE_LIMITED"
  | "EMAIL_NOT_VERIFIED"
  | "ONBOARDING_REQUIRED"
  | "ALREADY_ONBOARDED"
  | "SERVICE_UNAVAILABLE"
  | "PROFILE_INCOMPLETE"
  | "INTERNAL_ERROR";

export interface ErrorDetail {
  path: string;
  message: string;
}

export interface AppErrorOptions {
  cause?: unknown;
  details?: ErrorDetail[];
  internalMessage?: string;
}

export class AppError extends Error {
  readonly code: ErrorCode;
  readonly status: number;
  readonly publicMessage: string;
  readonly details?: ErrorDetail[];

  constructor(
    code: ErrorCode,
    status: number,
    publicMessage: string,
    options: AppErrorOptions = {},
  ) {
    super(options.internalMessage ?? publicMessage, { cause: options.cause });
    this.name = new.target.name;
    this.code = code;
    this.status = status;
    this.publicMessage = publicMessage;
    this.details = options.details;
  }
}

export class BadRequestError extends AppError {
  constructor(message = "Bad request", options?: AppErrorOptions) {
    super("BAD_REQUEST", 400, message, options);
  }
}

export class UnauthorizedError extends AppError {
  constructor(message = "Authentication required", options?: AppErrorOptions) {
    super("UNAUTHORIZED", 401, message, options);
  }
}

export class ForbiddenError extends AppError {
  constructor(
    message = "You do not have access to this resource",
    options?: AppErrorOptions,
  ) {
    super("FORBIDDEN", 403, message, options);
  }
}

/** Signed in, but the email address has not been confirmed yet. */
export class EmailNotVerifiedError extends AppError {
  constructor(options?: AppErrorOptions) {
    super(
      "EMAIL_NOT_VERIFIED",
      403,
      "Verify your email address to use this feature",
      options,
    );
  }
}

/** A social sign-in account that has not chosen CLIENT or PROFESSIONAL yet. */
export class OnboardingRequiredError extends AppError {
  constructor(options?: AppErrorOptions) {
    super(
      "ONBOARDING_REQUIRED",
      403,
      "Choose an account type to continue",
      options,
    );
  }
}

export class AlreadyOnboardedError extends AppError {
  constructor(options?: AppErrorOptions) {
    super("ALREADY_ONBOARDED", 409, "Account type is already set", options);
  }
}

/** A requested state change needs more profile information first. */
export class ProfileIncompleteError extends AppError {
  constructor(details: ErrorDetail[], options?: AppErrorOptions) {
    super("PROFILE_INCOMPLETE", 422, "Profile is not complete enough", {
      ...options,
      details,
    });
  }
}

export class NotFoundError extends AppError {
  constructor(message = "Resource not found", options?: AppErrorOptions) {
    super("NOT_FOUND", 404, message, options);
  }
}

export class ConflictError extends AppError {
  constructor(message = "Resource conflict", options?: AppErrorOptions) {
    super("CONFLICT", 409, message, options);
  }
}

export class PayloadTooLargeError extends AppError {
  constructor(message = "Payload too large", options?: AppErrorOptions) {
    super("PAYLOAD_TOO_LARGE", 413, message, options);
  }
}

export class UnsupportedMediaTypeError extends AppError {
  constructor(message = "Unsupported media type", options?: AppErrorOptions) {
    super("UNSUPPORTED_MEDIA_TYPE", 415, message, options);
  }
}

export class ValidationError extends AppError {
  constructor(details: ErrorDetail[], options?: AppErrorOptions) {
    super("VALIDATION_ERROR", 422, "Validation failed", {
      ...options,
      details,
    });
  }
}

export class RateLimitError extends AppError {
  readonly retryAfterSeconds: number;

  constructor(retryAfterSeconds: number, options?: AppErrorOptions) {
    super("RATE_LIMITED", 429, "Too many requests", options);
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

export class InternalError extends AppError {
  constructor(options?: AppErrorOptions) {
    super("INTERNAL_ERROR", 500, "Something went wrong", options);
  }
}

export class ServiceUnavailableError extends AppError {
  constructor(message = "Storage is temporarily unavailable") {
    super("SERVICE_UNAVAILABLE", 503, message);
  }
}
