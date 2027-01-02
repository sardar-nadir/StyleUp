"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { Loading } from "@/components/ui/loading";
import {
  emailProblem,
  nameProblem,
  signupPasswordProblem,
} from "@/lib/account-validation";
import { signupHref } from "@/lib/glow-id";
import { isBookingPath, peekReturn, rememberReturn } from "@/lib/return-path";
import {
  accountDestination,
  ownGlowIdPath,
  getAccount,
  RequestError,
  write,
  type Account,
  type AccountType,
  signOut,
} from "@/lib/styleup-api";

import {
  EmailField,
  Feedback,
  PasswordField,
  PrimaryButton,
  useAccount,
  useAuthPolicy,
  useSubmit,
} from "./auth-controls";
import { AuthShell, CREDENTIAL_ART } from "./auth-shell";
import { GlowIdField } from "./glow-id-field";
import { useGlowId } from "./use-glow-id";
import styles from "./auth.module.css";

/**
 * The email typed at sign-in when "Forgot password?" is pressed, so it needn't
 * be typed again. Kept in memory only, never in the address or on the device.
 */
let signInEmail = "";

const accountTypes = [
  {
    role: "CLIENT",
    label: "Client",
    description: "Discover Looks, find professionals and book beauty services.",
  },
  {
    role: "PROFESSIONAL",
    label: "Professional",
    description: "Build your GlowID, share your work and manage appointments.",
  },
] as const;

function AccountChoice({
  role,
  label,
  description,
}: (typeof accountTypes)[number]) {
  return (
    <>
      <span className={styles.choicePhoto}>
        <Image
          src={CREDENTIAL_ART[role]}
          alt=""
          width={1122}
          height={1402}
          loading="eager"
          unoptimized
        />
      </span>
      <span className={styles.choiceCopy}>
        <strong>{label}</strong>
        <span>{description}</span>
      </span>
      <span className={styles.choiceArrow} aria-hidden="true">
        <svg width="20" height="20" viewBox="0 0 20 20" fill="none">
          <path
            d="M2 10h16m-5-5 5 5-5 5"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </span>
    </>
  );
}

type ContinueTo = "onboarding" | "account" | "bookings";

/**
 * Where a signed-in person goes next: an unfinished step first, then the page
 * they were sent from, then the members' page they tried to open as a guest
 * (a booking only for clients), else GlowFeed. Their own GlowID is never
 * reopened, and verified administrators open the admin panel.
 */
function signedInHome(
  account: Account,
  continueTo?: ContinueTo,
  bookingReturn?: string,
) {
  const destination = accountDestination(account);
  if (destination !== "/glowid") return destination;
  if (continueTo === "onboarding") return "/onboarding";
  if (continueTo === "bookings" && account.role === "CLIENT")
    return "/bookings";
  const back = bookingReturn ?? peekReturn();
  const usable =
    back &&
    back.split("?")[0]?.toLowerCase() !==
      ownGlowIdPath(account).toLowerCase() &&
    (account.role === "CLIENT" || !isBookingPath(back));
  return usable ? back : "/glowfeed";
}

export function Credentials({
  mode,
  role,
  reset,
  continueTo,
  bookingReturn,
  initialGlowId,
}: {
  mode: "signup" | "login";
  role?: AccountType;
  reset?: boolean;
  continueTo?: ContinueTo;
  bookingReturn?: string;
  initialGlowId?: string;
}) {
  const router = useRouter();
  const session = useAccount();
  const task = useSubmit();
  const [nameError, setNameError] = useState("");
  const [emailError, setEmailError] = useState("");
  const [passwordError, setPasswordError] = useState("");
  // The account's real type, when it was used on the other type's page.
  const [otherRole, setOtherRole] = useState<AccountType>();
  const glowId = useGlowId(role ? initialGlowId : undefined);
  const signup = mode === "signup";
  const selectedRole = role ?? "CLIENT";
  const professional = selectedRole === "PROFESSIONAL";
  const roleName = professional ? "Professional" : "Client";
  const switchRole = professional ? "CLIENT" : "PROFESSIONAL";
  const switchLabel = `Switch to ${switchRole.toLowerCase()}`;
  const otherSignInParams = new URLSearchParams({
    role: switchRole.toLowerCase(),
  });
  if (continueTo) otherSignInParams.set("continue", continueTo);
  if (bookingReturn) otherSignInParams.set("booking", bookingReturn);
  const otherSignIn = `/login?${otherSignInParams}`;
  const chooseRole =
    signup && (!role || session.account?.onboarding.accountTypeRequired);

  /** Shows what sign-up still needs under each field; true when it can go on. */
  function checkSignup(form: HTMLFormElement) {
    const fields = new FormData(form);
    const email = String(fields.get("email")).trim();
    const problems = {
      name: nameProblem(String(fields.get("name"))),
      glowId: glowId.status === "empty" || glowId.status === "invalid",
      email: emailProblem(email),
      password: signupPasswordProblem(String(fields.get("password")), email),
    };
    setNameError(problems.name);
    glowId.reveal();
    setEmailError(problems.email);
    setPasswordError(problems.password);
    const first = Object.entries(problems).find(([, problem]) => problem)?.[0];
    if (!first) return true;
    form.querySelector<HTMLInputElement>(`[name="${first}"]`)?.focus();
    return false;
  }

  useEffect(() => {
    if (bookingReturn) rememberReturn(bookingReturn);
  }, [bookingReturn]);

  useEffect(() => {
    if (!session.account) return;
    if (mode === "signup" && session.account.onboarding.accountTypeRequired)
      return;
    router.replace(signedInHome(session.account, continueTo, bookingReturn));
  }, [bookingReturn, continueTo, mode, router, session.account]);

  if (session.error) {
    return (
      <AuthShell
        title={signup ? "Join StyleUp" : "Sign in to StyleUp"}
        accent="StyleUp"
        credentials
      >
        <Feedback error={session.error} />
        <button className={styles.textButton} onClick={session.retry}>
          Try again
        </button>
      </AuthShell>
    );
  }

  if (session.account && !chooseRole) {
    return (
      <main aria-busy="true">
        <Loading screen label="Opening your account…" />
      </main>
    );
  }

  if (chooseRole) {
    return (
      <AuthShell
        title="Join StyleUp"
        accent="StyleUp"
        description="How will you use StyleUp?"
        accountPicker
        member={Boolean(session.account)}
        credentials
      >
        {initialGlowId && !session.account && (
          <p className={styles.pickerHandle}>
            Your requested GlowID <strong>@{initialGlowId}</strong>
          </p>
        )}
        <div className={styles.choices}>
          {accountTypes.map((choice) =>
            session.account?.onboarding.accountTypeRequired ? (
              <button
                key={choice.role}
                type="button"
                disabled={task.pending}
                className={styles.choice}
                data-role={choice.role}
                onClick={() =>
                  void task.run(async () => {
                    try {
                      await write("/api/v1/users/me/onboarding", {
                        accountType: choice.role,
                      });
                    } catch (error) {
                      if (
                        !(error instanceof RequestError) ||
                        error.code !== "ALREADY_ONBOARDED"
                      )
                        throw error;
                    }
                    const account = await getAccount();
                    const destination = accountDestination(account);
                    router.replace(
                      destination === "/glowid" ? "/onboarding" : destination,
                    );
                  }, "We couldn’t set your account type.")
                }
              >
                <AccountChoice {...choice} />
              </button>
            ) : (
              <Link
                key={choice.role}
                className={styles.choice}
                data-role={choice.role}
                href={signupHref(initialGlowId, choice.role)}
              >
                <AccountChoice {...choice} />
              </Link>
            ),
          )}
        </div>
        <Feedback error={task.error} />
        {!session.account && (
          <p className={styles.pickerSignIn}>
            Already have an account? <Link href="/login">Sign in</Link>
          </p>
        )}
      </AuthShell>
    );
  }

  return (
    <AuthShell
      credentials
      role={selectedRole}
      title={
        signup
          ? `Create your ${roleName.toLowerCase()} account`
          : `${roleName} sign in`
      }
      accent={signup ? roleName.toLowerCase() : roleName}
      description={
        signup
          ? "Choose a GlowID to use across StyleUp."
          : "Sign in with the email you used to create your account."
      }
    >
      {reset && (
        <Feedback status="Your password was reset. Sign in with your new password." />
      )}
      <form
        method="post"
        className={styles.form}
        data-signup={signup || undefined}
        noValidate={signup}
        onSubmit={(event) => {
          if (signup && !checkSignup(event.currentTarget)) {
            event.preventDefault();
            task.setError("");
            return;
          }
          task.submit(
            event,
            async (fields) => {
              const email = String(fields.get("email")).trim();
              const password = String(fields.get("password"));
              setOtherRole(undefined);
              if (signup) {
                // The field itself says why a handle can't be used.
                if ((await glowId.settle()) !== "available") return;
                const name = String(fields.get("name")).trim();
                try {
                  await write("/api/auth/sign-up/email", {
                    name,
                    email,
                    password,
                    accountType: selectedRole,
                    glowId: glowId.handle,
                    callbackURL: new URL(
                      "/email-verified",
                      window.location.origin,
                    ).href,
                  });
                } catch (error) {
                  if (
                    error instanceof RequestError &&
                    error.code === "GLOW_ID_TAKEN"
                  ) {
                    glowId.markTaken();
                    return;
                  }
                  if (
                    error instanceof RequestError &&
                    error.code === "INVALID_EMAIL"
                  ) {
                    setEmailError("Enter a valid email address.");
                    return;
                  }
                  if (
                    error instanceof RequestError &&
                    error.code === "WEAK_PASSWORD"
                  ) {
                    setPasswordError(
                      "Choose a less predictable password that doesn’t contain your email name.",
                    );
                    return;
                  }
                  throw error;
                }
                const account = await getAccount();
                if (!account) throw new RequestError(401);
                const destination = accountDestination(account);
                router.replace(
                  destination === "/glowid" ? "/onboarding" : destination,
                );
                return;
              }
              const invalidEmail = emailProblem(email, false);
              setEmailError(invalidEmail);
              if (invalidEmail) return;
              await write("/api/auth/sign-in/email", { email, password });
              const account = await getAccount();
              if (!account) throw new RequestError(401);
              // Each page signs in its own kind of account. The password was
              // right, so naming the other kind tells nobody else anything.
              if (
                !account.onboarding.accountTypeRequired &&
                account.role !== "ADMIN" &&
                account.role !== selectedRole
              ) {
                await signOut();
                setOtherRole(account.role);
                return;
              }
              router.replace(signedInHome(account, continueTo, bookingReturn));
            },
            signup
              ? "We couldn’t create your account. Check your details and try again."
              : "The email or password is incorrect.",
          );
        }}
      >
        {signup && (
          <label className={styles.field}>
            Full name
            <input
              name="name"
              autoComplete="name"
              maxLength={100}
              required
              aria-describedby={nameError ? "signup-name-error" : undefined}
              aria-invalid={nameError ? true : undefined}
              onChange={() => setNameError("")}
              onBlur={(event) =>
                setNameError(nameProblem(event.currentTarget.value))
              }
            />
            {nameError && (
              <small
                id="signup-name-error"
                className={styles.fieldError}
                role="alert"
              >
                {nameError}
              </small>
            )}
          </label>
        )}
        {signup && <GlowIdField glowId={glowId} disabled={task.pending} />}
        <EmailField
          error={emailError}
          onEdit={() => setEmailError("")}
          registration={signup}
        />
        <PasswordField
          newPassword={signup}
          hint={signup}
          error={passwordError}
          onEdit={() => setPasswordError("")}
        />
        {!signup && (
          <Link
            className={styles.forgot}
            href="/forgot-password"
            onClick={(event) => {
              const form = event.currentTarget.closest("form");
              signInEmail = form
                ? String(new FormData(form).get("email") ?? "").trim()
                : "";
            }}
          >
            Forgot password?
          </Link>
        )}
        <Feedback error={task.error} />
        {!signup && !task.error && otherRole && otherRole !== selectedRole && (
          <p className={styles.error} role="alert">
            This email has a {otherRole.toLowerCase()} account.{" "}
            <Link href={otherSignIn}>
              Use {otherRole.toLowerCase()} sign in
            </Link>
          </p>
        )}
        <PrimaryButton pending={task.pending}>
          {signup ? "Create account" : "Sign in"}
        </PrimaryButton>
      </form>
      <div className={styles.related}>
        {signup ? (
          <>
            <p>
              Already have an account?{" "}
              <Link href={`/login?role=${selectedRole.toLowerCase()}`}>
                Sign in
              </Link>
            </p>
            <Link href={signupHref(glowId.handle, switchRole)}>
              {switchLabel}
            </Link>
          </>
        ) : (
          <>
            <p>
              New to StyleUp?{" "}
              <Link href={`/signup?role=${selectedRole.toLowerCase()}`}>
                Create an account
              </Link>
            </p>
            <Link href={otherSignIn}>{switchLabel}</Link>
          </>
        )}
      </div>
    </AuthShell>
  );
}

export function ForgotPassword() {
  const [email, setEmail] = useState(() => signInEmail);
  const [sent, setSent] = useState(false);
  const [deliveryUnavailable, setDeliveryUnavailable] = useState(false);
  const task = useSubmit();
  const { policy, error } = useAuthPolicy();
  const unavailable =
    deliveryUnavailable || policy?.passwordRecoveryAvailable === false;

  return (
    <AuthShell
      title={sent ? "Check your email" : "Forgot your password?"}
      description={
        unavailable
          ? "Password recovery is temporarily unavailable. Please try again later."
          : sent
            ? "If an account uses that email, you’ll receive a password reset link. Check your spam folder if it doesn’t arrive."
            : "Enter your email address and we’ll send you a link to reset your password."
      }
    >
      {error ? (
        <Feedback error={error} />
      ) : unavailable ? null : sent ? (
        <button
          className={styles.textButton}
          onClick={() => {
            setEmail("");
            setSent(false);
          }}
        >
          Use a different email
        </button>
      ) : (
        <form
          method="post"
          className={styles.form}
          onSubmit={(event) =>
            task.submit(
              event,
              async (fields) => {
                try {
                  await write("/api/auth/request-password-reset", {
                    email: String(fields.get("email")).trim(),
                  });
                  setSent(true);
                } catch (error) {
                  if (
                    error instanceof RequestError &&
                    error.code === "PASSWORD_RECOVERY_UNAVAILABLE"
                  ) {
                    setDeliveryUnavailable(true);
                    return;
                  }
                  throw error;
                }
              },
              "We couldn’t request a reset link. Try again.",
            )
          }
        >
          <EmailField email={email} />
          <Feedback error={task.error} />
          <PrimaryButton pending={task.pending}>Send reset link</PrimaryButton>
        </form>
      )}
      <p className={styles.related}>
        <Link href="/login">Back to sign in</Link>
      </p>
    </AuthShell>
  );
}

export function ResetPassword({ token }: { token?: string }) {
  const router = useRouter();
  const task = useSubmit();

  return (
    <AuthShell
      title="Reset your password"
      description={
        token
          ? "Choose a new password for your StyleUp account."
          : "This reset link is missing or invalid. Request a new link to continue."
      }
    >
      {token && (
        <form
          method="post"
          className={styles.form}
          onSubmit={(event) =>
            task.submit(
              event,
              async (fields) => {
                const newPassword = String(fields.get("newPassword"));
                if (newPassword !== fields.get("confirmation")) {
                  task.setError("The passwords don’t match.");
                  return;
                }
                await write("/api/auth/reset-password", { token, newPassword });
                router.replace("/login?reset=1");
              },
              "We couldn’t reset your password. Request a fresh link if this one has expired.",
            )
          }
        >
          <PasswordField
            label="New password"
            name="newPassword"
            newPassword
            hint
          />
          <PasswordField
            label="Confirm new password"
            name="confirmation"
            newPassword
          />
          <Feedback error={task.error} />
          <PrimaryButton pending={task.pending}>Reset password</PrimaryButton>
        </form>
      )}
      <p className={styles.related}>
        <Link href="/forgot-password">Request a new link</Link> ·{" "}
        <Link href="/login">Back to sign in</Link>
      </p>
    </AuthShell>
  );
}

export function VerifyEmail({
  callback,
  failed,
}: {
  callback: boolean;
  failed: boolean;
}) {
  const router = useRouter();
  const session = useAccount();
  const { policy, error: policyError } = useAuthPolicy();
  const task = useSubmit();
  const account = session.account;
  const canContinue = account
    ? account.emailVerified || account.emailVerificationRequired === false
    : account === null && policy?.emailVerificationRequired === false;
  const destination = accountDestination(account ?? null);
  // The link in the sign-up email continues to onboarding.
  const next =
    account && destination === "/glowid"
      ? callback
        ? "/onboarding"
        : signedInHome(account)
      : destination;
  const shouldContinue =
    canContinue &&
    (!failed || !account || account.emailVerificationRequired === false);

  useEffect(() => {
    if (!shouldContinue) return;
    router.replace(next);
  }, [next, router, shouldContinue]);

  if (shouldContinue) {
    return (
      <AuthShell title="Continue to StyleUp" member={Boolean(account)}>
        <p className={styles.related}>
          <Link href={next}>Continue</Link>
        </p>
      </AuthShell>
    );
  }

  if (!account && !policy && !policyError && !session.error) {
    return (
      <main aria-busy="true">
        <Loading screen label="Opening your account…" />
      </main>
    );
  }

  return (
    <AuthShell
      title="Verify your email"
      member={Boolean(account)}
      description={
        failed
          ? "This verification link is invalid or has expired. Request a fresh link below."
          : account?.emailVerified
            ? "Opening your account…"
            : "Open the link in your email to finish setting up your account."
      }
    >
      {session.error ? (
        <>
          <Feedback error={session.error} />
          <button className={styles.textButton} onClick={session.retry}>
            Try again
          </button>
        </>
      ) : !account && policyError ? (
        <Feedback error={policyError} />
      ) : account?.emailVerified ? (
        <p className={styles.related}>
          <Link href={next}>Continue to StyleUp</Link>
        </p>
      ) : account || (session.account === null && policy) ? (
        <>
          <form
            method="post"
            className={styles.form}
            onSubmit={(event) =>
              task.submit(
                event,
                async (fields) => {
                  await write("/api/auth/send-verification-email", {
                    email: account?.email ?? String(fields.get("email")).trim(),
                    callbackURL: new URL(
                      "/email-verified",
                      window.location.origin,
                    ).href,
                  });
                  task.setStatus(
                    "If verification is still needed, you’ll receive a new email.",
                  );
                },
                "We couldn’t send a verification link. Try again.",
              )
            }
          >
            {account ? (
              <p className={styles.email}>{account.email}</p>
            ) : (
              <EmailField />
            )}
            <Feedback error={task.error} status={task.status} />
            <PrimaryButton pending={task.pending}>
              Resend verification email
            </PrimaryButton>
          </form>
          <p className={styles.related}>
            {account ? (
              <>
                <button
                  type="button"
                  className={styles.textButton}
                  disabled={task.pending}
                  onClick={() =>
                    void task.run(async () => {
                      const current = await getAccount();
                      if (!current) {
                        router.replace("/login");
                        return;
                      }
                      if (accountDestination(current) === "/verify-email") {
                        task.setStatus(
                          "Your email is still unverified. Open the link in your inbox first.",
                        );
                        return;
                      }
                      const destination = accountDestination(current);
                      router.replace(
                        destination === "/glowid" ? "/onboarding" : destination,
                      );
                    }, "We couldn’t check your verification status.")
                  }
                >
                  I’ve verified my email
                </button>
                <button
                  type="button"
                  className={styles.textButton}
                  disabled={task.pending}
                  onClick={() =>
                    void task.run(async () => {
                      await signOut();
                      router.replace("/login");
                    }, "We couldn’t sign you out. Try again.")
                  }
                >
                  Use another account
                </button>
              </>
            ) : (
              <Link href="/login">Back to sign in</Link>
            )}
          </p>
        </>
      ) : (
        <Loading label="Checking your session…" />
      )}
    </AuthShell>
  );
}
