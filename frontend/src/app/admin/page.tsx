import Image from "next/image";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";

import { UserDirectory } from "@/components/admin/user-directory";
import styles from "@/components/admin/admin.module.css";
import { SignOutButton } from "@/components/auth/sign-out";
import { ActionButton } from "@/components/ui/action";
import { backendGateway } from "@/lib/backend-gateway";
import type { Account } from "@/lib/styleup-api";

export const metadata = { title: "Admin | StyleUp", robots: { index: false } };

async function checkAdmin() {
  const cookie = (await headers()).get("cookie");
  if (!cookie) redirect("/login");

  const gateway = backendGateway("/api/v1/users/me");
  if (!gateway) return false;
  const requestHeaders = new Headers({ cookie });
  if (gateway.assertion)
    requestHeaders.set("x-styleup-proxy", gateway.assertion);
  const response = await fetch(gateway.upstream, {
    headers: requestHeaders,
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(20_000),
  }).catch(() => null);

  if (response?.status === 401) redirect("/login");
  if (response?.status === 403) notFound();
  if (!response?.ok) return false;

  const body = (await response.json().catch(() => null)) as {
    data?: Pick<Account, "role" | "emailVerified">;
  } | null;
  if (!body?.data) return false;
  if (body.data.role !== "ADMIN") notFound();
  if (body.data.emailVerified !== true) redirect("/verify-email");
  return true;
}

export default async function AdminPage() {
  const allowed = await checkAdmin();

  return (
    <div className={styles.page}>
      <header className={styles.bar}>
        <div className={styles.barInner}>
          <Image
            src="/styleup/styleup-logo-light.svg"
            width={104}
            height={35}
            alt="StyleUp"
          />
          <span className={styles.barLabel}>Admin</span>
          <SignOutButton role="ADMIN" className={styles.signOut} />
        </div>
      </header>
      <main className={styles.main}>
        {allowed ? (
          <UserDirectory />
        ) : (
          <div className={styles.message}>
            <h1>Admin is temporarily unavailable</h1>
            <p role="alert">We couldn’t verify your access. Try again.</p>
            <form action="/admin">
              <ActionButton type="submit" variant="outline">
                Try again
              </ActionButton>
            </form>
          </div>
        )}
      </main>
    </div>
  );
}
