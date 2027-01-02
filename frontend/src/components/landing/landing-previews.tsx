"use client";

import { useState } from "react";

import { invalidGlowId, type GlowIdEntry } from "@/components/auth/use-glow-id";

import handleStyles from "./landing-page.module.css";

/** The GlowID request: says at once when a handle is taken, and offers others.
    Registration checks again and saves it. */
export function HandleField({
  id,
  glowId,
  compact = false,
}: {
  id: string;
  glowId: GlowIdEntry;
  compact?: boolean;
}) {
  // The page has two of these fields for one handle; only the used one speaks.
  const [used, setUsed] = useState(false);
  const { shown: status } = glowId;
  // Two fit on one line, which keeps the hero to one screen.
  const suggestions = glowId.suggestions.slice(0, 2);
  const feedback = `${id}-feedback`;

  return (
    <div className={handleStyles.handleGroup}>
      <label className={handleStyles.handleField} htmlFor={id}>
        <span className={compact ? handleStyles.handleLabelHidden : undefined}>
          Preferred handle
        </span>
        <span className={handleStyles.handleInput}>
          <span aria-hidden="true">@</span>
          <input
            id={id}
            value={glowId.value}
            onChange={(event) => glowId.edit(event.target.value)}
            onFocus={() => setUsed(true)}
            placeholder="glowID"
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            maxLength={80}
            aria-invalid={status === "invalid" || status === "taken"}
            aria-describedby={feedback}
          />
        </span>
      </label>
      <p
        id={feedback}
        className={handleStyles.handleFeedback}
        data-glow-status={status}
        role={used ? "status" : undefined}
      >
        {status === "checking" && "Checking availability…"}
        {status === "available" && "✓ GlowID is available"}
        {status === "invalid" && invalidGlowId(glowId)}
        {status === "taken" &&
          (suggestions.length
            ? "This GlowID is already taken. Try one of these:"
            : "This GlowID is already taken. Try another.")}
        {status === "error" &&
          "We couldn’t check this GlowID now. Sign-up checks it again."}
      </p>
      {status === "taken" && suggestions.length > 0 && (
        <div
          className={handleStyles.handleChoices}
          role="group"
          aria-label="Suggested GlowIDs"
        >
          {suggestions.map((suggestion) => (
            <button
              key={suggestion}
              type="button"
              onClick={() => {
                glowId.edit(suggestion);
                document.getElementById(id)?.focus();
              }}
            >
              @{suggestion}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
