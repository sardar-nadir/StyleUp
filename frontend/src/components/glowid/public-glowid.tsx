"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect } from "react";

import { Loading } from "@/components/ui/loading";
import { useAccount } from "@/components/auth/auth-controls";
import { ErrorBox, useRemote } from "@/components/booking/booking-shared";
import booking from "@/components/booking/booking.module.css";
import { Profile } from "@/components/booking/professional-profile";
import feed from "@/components/glowfeed/glowfeed.module.css";
import { MemberPage } from "@/components/glowfeed/glowfeed-header";
import { OwnerProfile } from "@/components/studio/owner-profile";
import { accountDestination, type Account } from "@/lib/styleup-api";

import { getPublicGlowId, type PublicClient } from "./client-api";
import { GlowIdHome } from "./glowid-home";
import styles from "./glowid.module.css";
import { PublicCard } from "./public-card";

/**
 * A GlowID's one address. Its owner gets the page with edit controls; everyone
 * else gets the public page. The backend decides what each may read or change.
 */
export function GlowIdPage({ glowId }: { glowId: string }) {
  const { account, error } = useAccount();
  if (account === undefined && !error)
    return (
      <main aria-busy="true">
        <Loading screen label="Opening GlowID…" />
      </main>
    );
  if (account?.glowId?.toLowerCase() === glowId.toLowerCase())
    return <Own account={account!} />;
  return <PublicGlowId glowId={glowId} account={account ?? null} />;
}

function Own({ account }: { account: Account }) {
  const router = useRouter();
  const destination = accountDestination(account);
  const ready = destination === "/glowid";
  useEffect(() => {
    if (!ready) router.replace(destination);
  }, [destination, ready, router]);
  if (!ready) return null;
  return account.role === "PROFESSIONAL" ? (
    <OwnerProfile account={account} />
  ) : (
    <GlowIdHome account={account} />
  );
}

/** What a share link or QR code opens: a professional's page or a client's card. */
function PublicGlowId({
  glowId,
  account,
}: {
  glowId: string;
  account: Account | null;
}) {
  const [state, retry] = useRemote(
    glowId,
    (signal) => getPublicGlowId(glowId, signal),
    "We couldn’t load this GlowID.",
  );

  const card = state.status === "ready" && state.data.type === "CLIENT";
  return (
    <MemberPage className={card ? "world-blend" : feed.page} blend={card}>
      {state.status === "loading" ? (
        <main aria-busy="true">
          <Loading screen label="Opening GlowID…" />
        </main>
      ) : state.status === "error" ? (
        <main className={booking.unavailable}>
          <ErrorBox message={state.message} retry={retry} />
        </main>
      ) : state.status === "missing" ? (
        <main className={booking.unavailable}>
          <h1>This GlowID isn’t available</h1>
          <p>It may be private, or the link may have changed.</p>
          <Link href="/glowfeed" className={booking.primary}>
            Open GlowFeed
          </Link>
        </main>
      ) : state.data.type === "CLIENT" ? (
        <ClientPage client={state.data} account={account} />
      ) : (
        <Profile pro={state.data} />
      )}
    </MemberPage>
  );
}

function ClientPage({
  client,
  account,
}: {
  client: PublicClient;
  account: Account | null;
}) {
  return (
    <main className={styles.home}>
      <div className={`${styles.homeInner} ${styles.public}`}>
        <PublicCard client={client} heading="h1" />
        <Link href={account ? "/glowfeed" : "/signup"} className={styles.white}>
          {account ? "Open GlowFeed" : "Get your GlowID"}
        </Link>
      </div>
    </main>
  );
}
