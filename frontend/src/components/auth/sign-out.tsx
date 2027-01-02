"use client";

import { useRouter } from "next/navigation";

import { forgetReturn } from "@/lib/return-path";
import { signOut, type Account } from "@/lib/styleup-api";

import { useSubmit } from "./auth-controls";
import styles from "./sign-out.module.css";

/** Signs out, then opens sign-in; public pages pass no role and stay open. */
export function useSignOut(role?: Account["role"]) {
  const router = useRouter();
  const { run, pending, error } = useSubmit(true);
  const leave = () =>
    void run(async () => {
      await signOut();
      // Signing in again starts at GlowFeed, not where this session began.
      forgetReturn();
      if (role === "ADMIN") window.location.replace("/login");
      else if (role) router.replace(`/login?role=${role.toLowerCase()}`);
      else window.location.reload();
    }, "We couldn’t sign you out. Try again.");
  return { leave, pending, error };
}

/** The Sign out button: the public header's, and the app's on phones. */
export function SignOutButton({
  role,
  className = "",
}: {
  role?: Account["role"];
  className?: string;
}) {
  const { leave, pending, error } = useSignOut(role);
  return (
    <div className={`${styles.signOut} ${className}`}>
      <button type="button" disabled={pending} onClick={leave}>
        Sign out
      </button>
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
