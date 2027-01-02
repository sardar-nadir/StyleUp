"use client";

import { useEffect, useState } from "react";

import {
  GLOW_ID_HINT,
  GLOW_ID_INVALID,
  GLOW_ID_MAX_LENGTH,
  GLOW_ID_MIN_LENGTH,
  GLOW_ID_PATTERN,
  normalizeGlowId,
} from "@/lib/glow-id";
import { RequestError, request } from "@/lib/styleup-api";

const CHECK_DELAY = 350;
const SETTLE_LIMIT = 8000;

type Result = {
  value: string;
  status: "available" | "taken" | "invalid" | "error";
  suggestions?: string[];
};

async function lookUp(handle: string, signal: AbortSignal): Promise<Result> {
  try {
    const { data } = await request<{
      data: { available: boolean; suggestions: string[] };
    }>(`/api/v1/glow-id/availability?handle=${encodeURIComponent(handle)}`, {
      signal,
    });
    return {
      value: handle,
      status: data.available ? "available" : "taken",
      suggestions: data.suggestions,
    };
  } catch (error) {
    return {
      value: handle,
      status:
        error instanceof RequestError && error.status === 422
          ? "invalid"
          : "error",
    };
  }
}

/** A typed GlowID and whether it is free, checked after a short pause. */
export function useGlowId(initial = "") {
  const [value, setValue] = useState(initial);
  const [result, setResult] = useState<Result>();
  const [attempt, setAttempt] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const handle = normalizeGlowId(value);
  const valid = GLOW_ID_PATTERN.test(handle);
  const current = result?.value === handle ? result : undefined;
  const status = !handle
    ? "empty"
    : !valid
      ? "invalid"
      : (current?.status ?? "checking");
  // A handle still being typed isn't a mistake yet: its format is only called
  // wrong once the form was sent, until it is corrected.
  const shown = valid ? status : revealed ? "invalid" : "empty";

  useEffect(() => {
    if (!valid) return;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      const next = await lookUp(handle, controller.signal);
      if (!controller.signal.aborted) setResult(next);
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
    /** The status to put on screen. */
    shown,
    suggestions: current?.suggestions ?? [],
    reserved: valid && status === "invalid",
    edit(typed: string) {
      const cleaned = typed.replace(/^\s*@+/, "").toLowerCase();
      const next = normalizeGlowId(cleaned);
      if (next !== handle) setResult(undefined);
      if (!next || GLOW_ID_PATTERN.test(next)) setRevealed(false);
      setValue(cleaned);
    },
    /** The answer for what is typed now, without waiting for the pause. */
    async settle() {
      if (status !== "checking") return status;
      const next = await lookUp(handle, AbortSignal.timeout(SETTLE_LIMIT));
      // Typing clears the result, so one that is there now is newer.
      setResult((newer) => newer ?? next);
      return next.status;
    },
    /** The form was sent: from now a wrong format shows as an error. */
    reveal() {
      if (!valid) setRevealed(true);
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

export type GlowIdEntry = ReturnType<typeof useGlowId>;

/** What is wrong with the typed GlowID, in one line. */
export function invalidGlowId({ reserved, handle }: GlowIdEntry) {
  if (reserved) return "Invalid GlowID. This name is reserved.";
  return handle.length < GLOW_ID_MIN_LENGTH ||
    handle.length > GLOW_ID_MAX_LENGTH
    ? `Invalid GlowID. ${GLOW_ID_HINT}.`
    : `Invalid GlowID. ${GLOW_ID_INVALID}`;
}
