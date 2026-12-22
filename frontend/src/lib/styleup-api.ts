export type AccountType = "CLIENT" | "PROFESSIONAL";

export type Account = {
  name: string;
  email: string;
  emailVerified: boolean;
  emailVerificationRequired: boolean;
  role: AccountType | "ADMIN";
  glowId: string | null;
  shareUrl: string | null;
  onboarding: { accountTypeRequired: boolean };
};

export class RequestError extends Error {
  constructor(
    readonly status: number,
    readonly code?: string,
  ) {
    super(`Request failed (${status})`);
  }
}

export async function request<T>(
  path: `/api/${string}`,
  options?: RequestInit,
): Promise<T> {
  const response = await fetch(path, {
    ...options,
    credentials: "same-origin",
    cache: "no-store",
  });
  const body = await response.json().catch(() => undefined);
  if (!response.ok || body === undefined) {
    throw new RequestError(response.status, body?.error?.code ?? body?.code);
  }
  return body as T;
}

export function write<T>(
  path: `/api/${string}`,
  body: object,
  method = "POST",
) {
  return request<T>(path, {
    method,
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

export async function getAccount(signal?: AbortSignal) {
  try {
    // The guest-safe endpoint returns null. Discard its session body and use
    // the product account DTO to determine role and verification status.
    if ((await request<unknown>("/api/auth/get-session", { signal })) === null)
      return null;
    const { data } = await request<{ data: Account }>("/api/v1/users/me", {
      signal,
    });
    return data;
  } catch (error) {
    if (error instanceof RequestError && error.status === 401) return null;
    throw error;
  }
}

export async function getAuthPolicy(signal?: AbortSignal) {
  const { data } = await request<{
    data: {
      emailVerificationRequired: boolean;
      passwordRecoveryAvailable: boolean;
    };
  }>("/api/v1/auth-policy", { signal });
  return data;
}

export function accountDestination(account: Account | null) {
  if (!account) return "/login";
  if (account.onboarding.accountTypeRequired) return "/signup";
  if (!account.emailVerified && account.emailVerificationRequired !== false)
    return "/verify-email";
  return "/account";
}

export function errorMessage(error: unknown, fallback: string) {
  if (error instanceof TypeError)
    return "We couldn’t connect to StyleUp. Check your connection and try again.";
  if (!(error instanceof RequestError)) return fallback;

  if (error.status === 429)
    return "Too many attempts. Wait a little before trying again.";
  if (error.code === "PASSWORD_RECOVERY_UNAVAILABLE")
    return "Password recovery is temporarily unavailable.";
  if (error.status >= 500)
    return "StyleUp is temporarily unavailable. Try again in a moment.";

  switch (error.code) {
    case "WEAK_PASSWORD":
      return "Choose a less common password that doesn’t contain your email name.";
    case "USER_ALREADY_EXISTS":
    case "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL":
      return "There’s already an account with this email. Sign in or reset your password.";
    case "INVALID_GLOW_ID":
      return "Choose a valid, unreserved GlowID.";
    case "GLOW_ID_TAKEN":
      return "This GlowID is already taken.";
    case "INVALID_EMAIL_OR_PASSWORD":
      return "The email or password is incorrect.";
    case "INVALID_TOKEN":
    case "TOKEN_EXPIRED":
    case "PASSWORD_RESET_TOKEN_INVALID":
      return "This link has expired or has already been used. Request a new one.";
    case "EMAIL_NOT_VERIFIED":
      return "Verify your email before continuing.";
    case "VALIDATION_ERROR":
      return "Check the form fields and try again.";
    default:
      return fallback;
  }
}
