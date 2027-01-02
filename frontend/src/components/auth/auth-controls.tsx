"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";

import { emailProblem, suggestEmail } from "@/lib/account-validation";
import { ActionButton } from "@/components/ui/action";
import {
  errorMessage,
  currentAccount,
  getAuthPolicy,
  knownAccount,
  RequestError,
  type Account,
} from "@/lib/styleup-api";

import styles from "./auth.module.css";

export const PASSWORD_HINT = "At least 10 characters";

export function PasswordField({
  label = "Password",
  name = "password",
  newPassword = false,
  hint = false,
  error,
  onEdit,
}: {
  label?: string;
  name?: string;
  newPassword?: boolean;
  hint?: boolean;
  error?: string;
  onEdit?: () => void;
}) {
  const [visible, setVisible] = useState(false);

  return (
    <div className={styles.field}>
      <label htmlFor={name}>{label}</label>
      <div className={styles.password}>
        <input
          id={name}
          name={name}
          type={visible ? "text" : "password"}
          autoComplete={newPassword ? "new-password" : "current-password"}
          minLength={newPassword ? 10 : undefined}
          maxLength={128}
          aria-describedby={
            error ? `${name}-error` : hint ? `${name}-hint` : undefined
          }
          aria-invalid={error ? true : undefined}
          onChange={onEdit}
          required
        />
        <button
          type="button"
          aria-controls={name}
          onClick={() => setVisible(!visible)}
        >
          {visible ? "Hide" : "Show"}{" "}
          <span className={styles.srOnly}>{label.toLowerCase()}</span>
        </button>
      </div>
      {error ? (
        <small id={`${name}-error`} className={styles.fieldError} role="alert">
          {error}
        </small>
      ) : (
        hint && <small id={`${name}-hint`}>{PASSWORD_HINT}</small>
      )}
    </div>
  );
}

export function EmailField({
  email,
  error,
  onEdit,
  registration = false,
}: {
  email?: string;
  error?: string;
  onEdit?: () => void;
  registration?: boolean;
}) {
  const [value, setValue] = useState(email ?? "");
  const [touched, setTouched] = useState(false);
  const [validationError, setValidationError] = useState("");
  const field = useRef<HTMLInputElement>(null);
  const message = (touched && validationError) || error;
  const suggestion =
    registration && touched && !message ? suggestEmail(value) : undefined;

  function validate(input: HTMLInputElement) {
    const problem =
      emailProblem(input.value, registration) ||
      (input.validity.typeMismatch ? "Enter a valid email address." : "");
    input.setCustomValidity(problem);
    setValidationError(problem);
  }

  return (
    <div className={styles.field}>
      <label htmlFor="email">Email address</label>
      <input
        id="email"
        type="email"
        name="email"
        autoComplete="email"
        value={value}
        maxLength={254}
        required
        ref={field}
        aria-invalid={message ? true : undefined}
        aria-describedby={message || suggestion ? "email-feedback" : undefined}
        onChange={(event) => {
          onEdit?.();
          // Nothing was wrong, so wait until they finish typing again.
          if (!message) setTouched(false);
          setValue(event.currentTarget.value);
          validate(event.currentTarget);
        }}
        onBlur={(event) => {
          setTouched(true);
          validate(event.currentTarget);
        }}
        onInvalid={(event) => {
          setTouched(true);
          validate(event.currentTarget);
        }}
      />
      {message ? (
        <small id="email-feedback" className={styles.fieldError} role="alert">
          {message}
        </small>
      ) : suggestion ? (
        <small id="email-feedback">
          Did you mean{" "}
          <button
            type="button"
            className={styles.textButton}
            onClick={() => {
              setValue(suggestion);
              setValidationError("");
              field.current?.setCustomValidity("");
            }}
          >
            {suggestion}
          </button>
          ?
        </small>
      ) : null}
    </div>
  );
}

export function PrimaryButton({
  pending,
  children,
}: {
  pending: boolean;
  children: string;
}) {
  return (
    <ActionButton type="submit" className={styles.primary} disabled={pending}>
      {pending ? "Please wait…" : children}
    </ActionButton>
  );
}

export function Feedback({
  error,
  status,
}: {
  error?: string;
  status?: string;
}) {
  if (error)
    return (
      <p className={styles.error} role="alert">
        {error}
      </p>
    );
  if (status)
    return (
      <p className={styles.status} role="status">
        {status}
      </p>
    );
  return null;
}

export { currentAccount };

/** Who is signed in: at once when this tab knows, then checked again. */
export function useAccount() {
  const [account, setAccount] = useState<Account | null | undefined>(
    knownAccount,
  );
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let live = true;
    currentAccount().then(
      (value) => {
        if (live) setAccount(value);
      },
      (cause) => {
        // A failed recheck doesn't take away a screen that already works.
        if (live && !knownAccount())
          setError(errorMessage(cause, "We couldn’t check your session."));
      },
    );
    return () => {
      live = false;
    };
  }, [attempt]);

  return {
    account,
    error,
    retry: () => {
      setError("");
      setAccount(undefined);
      setAttempt(attempt + 1);
    },
  };
}

export function useAuthPolicy() {
  const [policy, setPolicy] =
    useState<Awaited<ReturnType<typeof getAuthPolicy>>>();
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    getAuthPolicy(controller.signal).then(
      (value) => {
        if (!controller.signal.aborted) setPolicy(value);
      },
      (cause) => {
        if (!controller.signal.aborted)
          setError(
            errorMessage(cause, "We couldn’t check email availability."),
          );
      },
    );
    return () => controller.abort();
  }, []);

  return { policy, error };
}

export function useSubmit(protectedAction = false) {
  const router = useRouter();
  const busy = useRef(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");

  async function run(action: () => Promise<void>, fallback: string) {
    if (busy.current) return;
    busy.current = true;
    setPending(true);
    setError("");
    setStatus("");
    try {
      await action();
    } catch (cause) {
      if (protectedAction && cause instanceof RequestError) {
        if (cause.status === 401) {
          router.replace("/login");
          return;
        }
        if (cause.code === "EMAIL_NOT_VERIFIED") {
          router.replace("/verify-email");
          return;
        }
      }
      setError(errorMessage(cause, fallback));
    } finally {
      busy.current = false;
      setPending(false);
    }
  }

  function submit(
    event: FormEvent<HTMLFormElement>,
    action: (fields: FormData) => Promise<void>,
    fallback: string,
  ) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    void run(() => action(fields), fallback);
  }

  return { pending, error, status, setError, setStatus, submit, run };
}
