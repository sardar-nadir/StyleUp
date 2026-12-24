"use client";

import { normalizeGlowId } from "@/lib/glow-id";

import handleStyles from "./landing-page.module.css";

/** Entering a handle here is a preference; registration checks and saves it. */
export function HandleField({
  id,
  handle,
  onHandle,
  compact = false,
}: {
  id: string;
  handle: string;
  onHandle: (value: string) => void;
  compact?: boolean;
}) {
  return (
    <label className={handleStyles.handleField} htmlFor={id}>
      <span className={compact ? handleStyles.handleLabelHidden : undefined}>
        Preferred handle
      </span>
      <span className={handleStyles.handleInput}>
        <span aria-hidden="true">@</span>
        <input
          id={id}
          value={handle}
          onChange={(event) => onHandle(normalizeGlowId(event.target.value))}
          placeholder="yourhandle"
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          maxLength={80}
        />
      </span>
    </label>
  );
}
