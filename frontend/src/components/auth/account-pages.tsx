"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

import { Loading } from "@/components/ui/loading";
import { ClientOnboarding } from "@/components/onboarding/client-onboarding";

import { AccountHome, Onboarding, ProtectedAccount } from "./glowid-onboarding";

/** `/glowid`: sends people to their own GlowID page. Admins have no GlowID. */
export function AccountPage() {
  return (
    <ProtectedAccount area="account">
      {(account) =>
        account.role === "ADMIN" ? (
          <AccountHome account={account} />
        ) : (
          <OwnPage glowId={account.glowId} />
        )
      }
    </ProtectedAccount>
  );
}

function OwnPage({ glowId }: { glowId: string | null }) {
  const router = useRouter();
  useEffect(() => {
    router.replace(
      glowId ? `/glowid/${encodeURIComponent(glowId)}` : "/onboarding",
    );
  }, [glowId, router]);
  return (
    <main aria-busy="true">
      <Loading screen label="Opening GlowID…" />
    </main>
  );
}

export function OnboardingPage() {
  return (
    <ProtectedAccount area="onboarding">
      {(account) =>
        account.role === "ADMIN" ? (
          <AccountHome account={account} />
        ) : account.role === "CLIENT" ? (
          <ClientOnboarding account={account} />
        ) : (
          <Onboarding account={account} />
        )
      }
    </ProtectedAccount>
  );
}
