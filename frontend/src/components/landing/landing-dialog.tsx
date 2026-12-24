"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";

import { Loading } from "@/components/ui/loading";
import { useSubmit } from "@/components/auth/auth-controls";
import { ActionButton } from "@/components/ui/action";
import { errorMessage, request, write } from "@/lib/styleup-api";

import type { World } from "./content";
import styles from "./landing-dialog.module.css";

type Capabilities = { booking: boolean; content: boolean; waitlist: boolean };
type Professional = {
  slug: string;
  glowId: string;
  displayName: string;
  businessName: string | null;
  services: {
    id: string;
    name: string;
    priceMinor: number;
    currency: string;
  }[];
};

function formatPrice(priceMinor: number, currency: string) {
  const formatter = new Intl.NumberFormat("en", {
    style: "currency",
    currency,
  });
  const digits = formatter.resolvedOptions().maximumFractionDigits ?? 2;
  return formatter.format(priceMinor / 10 ** digits);
}

/** Public discovery and email waitlists follow the selected World's capabilities. */
export function LandingDialog({
  world,
  onClose,
  onJoined,
}: {
  world: World;
  onClose: () => void;
  onJoined?: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [capabilities, setCapabilities] = useState<Capabilities>();
  const [professionals, setProfessionals] = useState<Professional[]>([]);
  const [joined, setJoined] = useState(false);
  const [loading, setLoading] = useState(true);
  const [retry, setRetry] = useState(0);
  const [loadError, setLoadError] = useState("");
  const [discoveryError, setDiscoveryError] = useState(false);
  const task = useSubmit();

  useEffect(() => {
    const element = dialog.current;
    if (element && !element.open) element.showModal();
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    async function load() {
      try {
        const { data } = await request<{
          data: { capabilities: Capabilities };
        }>(`/api/v1/worlds/${world.slug}`, { signal });
        if (signal.aborted) return;
        setCapabilities(data.capabilities);
        if (data.capabilities.content) {
          const params = new URLSearchParams({ world: world.slug, limit: "8" });
          try {
            const { data } = await request<{ data: Professional[] }>(
              `/api/v1/discovery/professionals?${params}`,
              { signal },
            );
            if (!signal.aborted) setProfessionals(data);
          } catch {
            if (!signal.aborted) setDiscoveryError(true);
          }
        }
      } catch (error) {
        if (!signal.aborted)
          setLoadError(
            errorMessage(
              error,
              "StyleUp could not load this right now. Try again.",
            ),
          );
      } finally {
        if (!signal.aborted) setLoading(false);
      }
    }
    void load();
    return () => controller.abort();
  }, [retry, world.slug]);

  return (
    <dialog
      ref={dialog}
      className={styles.dialog}
      aria-labelledby="landing-dialog-title"
      data-world={world.slug}
      onClose={onClose}
    >
      <div className={styles.header}>
        <h2 id="landing-dialog-title">{world.name} World</h2>
        <button
          type="button"
          className={styles.close}
          aria-label="Close"
          onClick={() => dialog.current?.close()}
        >
          ×
        </button>
      </div>
      {loading && <Loading label={`Opening ${world.name} World…`} />}
      {loadError && (
        <div className={styles.stack}>
          <p role="alert">{loadError}</p>
          <ActionButton
            onClick={() => {
              setLoadError("");
              setLoading(true);
              setRetry(retry + 1);
            }}
          >
            Try again
          </ActionButton>
        </div>
      )}
      {!loading && !loadError && capabilities && (
        <div className={styles.stack}>
          <p className={styles.status}>
            {capabilities.booking
              ? "Hair comes first, with a pilot planned in Brooklyn"
              : "Booking isn’t open yet"}
          </p>
          {capabilities.waitlist && !joined && (
            <form
              method="post"
              className={styles.stack}
              onSubmit={(event) =>
                task.submit(
                  event,
                  async (fields) => {
                    await write(`/api/v1/worlds/${world.slug}/waitlist/email`, {
                      email: String(fields.get("email")).trim(),
                    });
                    setJoined(true);
                    onJoined?.();
                  },
                  "We couldn’t join the waitlist. Check your email address and try again.",
                )
              }
            >
              <p>
                Leave your email and we’ll use it only to tell you when{" "}
                {world.name} booking opens. We don’t have a date yet.
              </p>
              <label>
                Email
                <input
                  type="email"
                  name="email"
                  autoComplete="email"
                  maxLength={254}
                  required
                />
              </label>
              {task.error && <p role="alert">{task.error}</p>}
              <ActionButton type="submit" disabled={task.pending}>
                {task.pending ? "Joining…" : "Join the waitlist"}
              </ActionButton>
            </form>
          )}
          {joined && (
            <p role="status">You&apos;re on the {world.name} waitlist.</p>
          )}
          {capabilities.content && professionals.length > 0 && (
            <div className={styles.stack}>
              <h3>Explore professionals</h3>
              <ul className={styles.results}>
                {professionals.map((professional) => (
                  <li key={professional.glowId}>
                    <Link href={`/p/${professional.slug}`}>
                      <strong>{professional.displayName}</strong>
                    </Link>
                    {professional.businessName && (
                      <p>{professional.businessName}</p>
                    )}
                    {professional.services.length > 0 && (
                      <ul>
                        {professional.services.map((service) => (
                          <li key={service.id}>
                            {service.name} ·{" "}
                            {formatPrice(service.priceMinor, service.currency)}
                          </li>
                        ))}
                      </ul>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {discoveryError && (
            <p role="status">
              Professional listings are temporarily unavailable.
            </p>
          )}
          {capabilities.content &&
            !discoveryError &&
            capabilities.booking &&
            professionals.length === 0 && (
              <p>There are no professionals to show in this World right now.</p>
            )}
        </div>
      )}
    </dialog>
  );
}
