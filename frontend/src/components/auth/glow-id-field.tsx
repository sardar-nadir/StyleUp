"use client";

import { useId } from "react";

import { GLOW_ID_HINT } from "@/lib/glow-id";

import styles from "./auth.module.css";
import { invalidGlowId, type GlowIdEntry } from "./use-glow-id";

export function GlowIdField({
  glowId,
  disabled,
}: {
  glowId: GlowIdEntry;
  disabled?: boolean;
}) {
  const field = useId();
  const feedback = `${field}-feedback`;
  const { shown: status, suggestions } = glowId;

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
        {status === "invalid" && invalidGlowId(glowId)}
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
