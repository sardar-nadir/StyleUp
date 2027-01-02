"use client";

import { useEffect, useState, useSyncExternalStore } from "react";

import {
  currentAccount,
  knownAccount,
  ownGlowIdPath,
  signedInHere,
  type Account,
} from "@/lib/styleup-api";

const never = () => () => {};

/**
 * Whether to offer their GlowID instead of signing in: undefined until the
 * browser has said. Only someone who was signed in here is checked with the
 * server, so other visitors cost no requests. `account` is there once the
 * server has answered; `failed` says it could not.
 */
export function useSignedIn() {
  const here = useSyncExternalStore(never, signedInHere, () => undefined);
  const [account, setAccount] = useState<Account | null | undefined>(
    knownAccount,
  );
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!here) return;
    let live = true;
    currentAccount().then(
      (value) => live && setAccount(value),
      // Their GlowID page explains a failed check, with a retry.
      () => live && setFailed(true),
    );
    return () => {
      live = false;
    };
  }, [here]);

  return {
    signedIn: here && account !== null,
    path: ownGlowIdPath(account),
    account,
    failed,
  };
}
