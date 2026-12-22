"use client";

import { useEffect, useId, useState } from "react";

import {
  GLOW_ID_HINT,
  GLOW_ID_INVALID,
  GLOW_ID_PATTERN,
  normalizeGlowId,
} from "@/lib/glow-id";
import { RequestError, request } from "@/lib/styleup-api";

import styles from "./auth.module.css";

const CHECK_DELAY = 350;

type Result = {
  value: string;
  status: "available" | "taken" | "invalid" | "error";
  suggestions?: string[];
};

export function useGlowId(initial = "") {
  const [value, setValue] = useState(initial);
  const [result, setResult] = useState<Result>();
  const [attempt, setAttempt] = useState(0);
  const handle = normalizeGlowId(value);
  const valid = GLOW_ID_PATTERN.test(handle);
  const current = result?.value === handle ? result : undefined;
  const status = !handle
    ? "empty"
    : !valid
      ? "invalid"
      : (current?.status ?? "checking");

  useEffect(() => {
    if (!valid) return;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const { data } = await request<{
          data: { available: boolean; suggestions: string[] };
        }>(
          `/api/v1/glow-id/availability?handle=${encodeURIComponent(handle)}`,
          {
            signal: controller.signal,
          },
        );
        if (!controller.signal.aborted)
          setResult({
            value: handle,
            status: data.available ? "available" : "taken",
            suggestions: data.suggestions,
          });
      } catch (error) {
        if (!controller.signal.aborted)
          setResult({
            value: handle,
            status:
              error instanceof RequestError && error.status === 422
                ? "invalid"
                : "error",
          });
      }
    }, CHECK_DELAY);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [attempt, handle, valid]);

  return {
    value,
    handle,
    status,
    suggestions: current?.suggestions ?? [],
    reserved: valid && status === "invalid",
    edit(next: string) {
      const cleaned = next.replace(/^\s*@+/, "").toLowerCase();
      if (normalizeGlowId(cleaned) !== handle) setResult(undefined);
      setValue(cleaned);
    },
    retry() {
      setResult(undefined);
      setAttempt((count) => count + 1);
    },
    markTaken() {
      setResult({ value: handle, status: "taken" });
      setAttempt((count) => count + 1);
    },
  };
}

export function GlowIdField({
  glowId,
  disabled,
}: {
  glowId: ReturnType<typeof useGlowId>;
  disabled?: boolean;
}) {
  const field = useId();
  const feedback = `${field}-feedback`;
  const { status, suggestions } = glowId;

  return (
    <div className={styles.field}>
      <label htmlFor={field}>GlowID</label>
      <div className={styles.glowIdInput}>
        <span aria-hidden="true">@</span>
        <input
          id={field}
          name="glowId"
          value={glowId.value}
          onChange={(event) => glowId.edit(event.target.value)}
          placeholder="yourhandle"
          autoCapitalize="none"
          autoComplete="off"
          spellCheck={false}
          maxLength={80}
          required
          disabled={disabled}
          aria-invalid={status === "invalid" || status === "taken"}
          aria-describedby={feedback}
        />
      </div>
      <small id={feedback} data-glow-status={status} role="status">
        {status === "empty" && GLOW_ID_HINT}
        {status === "checking" && "Checking availability…"}
        {status === "available" && (
          <>
            <span aria-hidden="true">✓ </span>GlowID is available
          </>
        )}
        {status === "invalid" &&
          (glowId.reserved
            ? "Invalid GlowID. This name is reserved."
            : glowId.value.length < 4 || glowId.value.length > 32
              ? `Invalid GlowID. ${GLOW_ID_HINT}.`
              : `Invalid GlowID. ${GLOW_ID_INVALID}`)}
        {status === "taken" && "This GlowID is already taken."}
        {status === "error" && "Unable to check availability."}
      </small>
      {status === "error" && (
        <button
          type="button"
          className={styles.glowIdChoice}
          onClick={glowId.retry}
        >
          Retry availability check
        </button>
      )}
      {status === "taken" && suggestions.length > 0 && (
        <div
          className={styles.glowIdSuggestions}
          role="group"
          aria-label="Suggested GlowIDs"
        >
          {suggestions.map((suggestion) => (
            <button
              key={suggestion}
              type="button"
              className={styles.glowIdChoice}
              onClick={() => glowId.edit(suggestion)}
            >
              @{suggestion}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
