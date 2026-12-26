"use client";

import { useEffect, useRef, useState } from "react";

import { currentAccount, useAccount } from "@/components/auth/auth-controls";
import { WORLDS, type World } from "@/components/landing/content";
import { LandingDialog } from "@/components/landing/landing-dialog";
import { errorMessage, request, write, type Account } from "@/lib/styleup-api";

import styles from "./glowfeed.module.css";

const WAITING = WORLDS.slice(1);

const isMember = (account: Account | null | undefined) =>
  account?.role === "CLIENT" || account?.role === "PROFESSIONAL";

/**
 * Joining and leaving World waitlists: members in one tap (again to leave),
 * guests with their email in the World dialog. Shared by GlowFeed's chips and
 * Explore's Coming Soon banner.
 */
export function useWorldWaitlist() {
  const { account } = useAccount();
  const member = isMember(account);
  const [joined, setJoined] = useState<string[]>([]);
  const [asking, setAsking] = useState<World | null>(null);
  const [pending, setPending] = useState<string>();
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const busy = useRef(false);

  useEffect(() => {
    if (!member) return;
    const controller = new AbortController();
    request<{ data: { world: { slug: string } }[] }>("/api/v1/waitlist/me", {
      signal: controller.signal,
    }).then(
      ({ data }) => {
        if (!controller.signal.aborted)
          setJoined((now) => [
            ...new Set([...now, ...data.map(({ world }) => world.slug)]),
          ]);
      },
      // Joining twice is safe, so the chips still work without this.
      () => undefined,
    );
    return () => controller.abort();
  }, [member]);

  async function choose(world: World) {
    if (busy.current) return;
    busy.current = true;
    setPending(world.slug);
    setMessage("");
    setError("");
    const leaving = joined.includes(world.slug);
    try {
      if (!isMember(account === undefined ? await currentAccount() : account)) {
        setAsking(world);
        return;
      }
      const path = `/api/v1/worlds/${world.slug}/waitlist` as const;
      if (leaving) await request(path, { method: "DELETE" });
      else await write(path, {});
      setJoined((now) =>
        leaving
          ? now.filter((slug) => slug !== world.slug)
          : [...now, world.slug],
      );
      setMessage(
        leaving
          ? `You left the ${world.name} waitlist.`
          : `You’re on the ${world.name} waitlist. Tap again to leave.`,
      );
    } catch (cause) {
      setError(
        errorMessage(
          cause,
          `We couldn’t update the ${world.name} waitlist. Try again.`,
        ),
      );
    } finally {
      busy.current = false;
      setPending(undefined);
    }
  }

  const dialog = asking && (
    <LandingDialog
      world={asking}
      onClose={() => setAsking(null)}
      onJoined={() => setJoined((now) => [...new Set([...now, asking.slug])])}
    />
  );

  return { joined, pending, message, error, choose, dialog };
}

/** Hair, then the five Worlds still to open. Tapping one joins its waitlist. */
export function WorldWaitlist() {
  const { joined, pending, message, error, choose, dialog } =
    useWorldWaitlist();

  return (
    <div className={styles.worldNote}>
      <ul aria-label="Beauty Worlds">
        <li>
          <span className={styles.worldTag} data-world="hair">
            Hair
          </span>
        </li>
        {WAITING.map((world) => {
          const on = joined.includes(world.slug);
          return (
            <li key={world.slug}>
              <button
                type="button"
                className={styles.worldChip}
                data-world={world.slug}
                aria-pressed={on}
                aria-label={`${world.name} waitlist`}
                aria-busy={pending === world.slug || undefined}
                onClick={() => void choose(world)}
              >
                <span aria-hidden="true">
                  {on && (
                    <svg viewBox="0 0 12 12" width="12" height="12">
                      <path d="M2.5 6.4l2.4 2.4 4.6-5.2" />
                    </svg>
                  )}
                </span>
                {world.name}
              </button>
            </li>
          );
        })}
      </ul>
      {error ? (
        <p role="alert">{error}</p>
      ) : (
        <p role="status">
          {message ||
            "Hair comes first. Tap another World to join its waitlist."}
        </p>
      )}
      {dialog}
    </div>
  );
}
