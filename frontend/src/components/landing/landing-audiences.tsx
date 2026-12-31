import Image from "next/image";
import { useSyncExternalStore, type KeyboardEvent } from "react";

import { ActionButton, ActionLink } from "@/components/ui/action";
import type { AccountType } from "@/lib/styleup-api";

import { AUDIENCE_ANCHORS, LANDING_MEDIA } from "./content";
import { useSignedIn } from "./use-signed-in";
import styles from "./landing-audiences.module.css";

const AUDIENCES = [
  {
    id: "client",
    role: "CLIENT",
    world: "eyes",
    label: "For Clients",
    title: "Your beauty. Your journey. Your world.",
    benefits: [
      ["Find your next Look", "Browse GlowFeed for ideas you want to try."],
      [
        "Find your people",
        "Explore portfolios and find a professional who gets your style.",
      ],
      [
        "Make GlowID yours",
        "Choose a photo and Beauty Worlds that reflect your style.",
      ],
      [
        "Keep track of visits",
        "Track requests and rebook from your private visit history.",
      ],
    ],
    planned: "Saving Looks and connecting in Beauty Circles are planned.",
    join: "Join as a Client",
    preview: { app: "GlowFeed", title: "Knotless braids", detail: "Hair Look" },
  },
  {
    id: "professional",
    role: "PROFESSIONAL",
    world: "hair",
    label: "For Professionals",
    title: "Your craft. Your business. Your world.",
    benefits: [
      [
        "Showcase your work",
        "Publish photo Looks so new clients can discover your craft.",
      ],
      [
        "A portable GlowID",
        "Take your profile and portfolio with you when you move studios.",
      ],
      ["Link Looks to services", "Turn eligible Looks into real appointments."],
      [
        "Bring clients back",
        "Manage requests in Studio and help past clients rebook.",
      ],
    ],
    planned: "Collaboration through Beauty Circles is planned.",
    join: "Join as a Professional",
    preview: {
      app: "Studio",
      title: "Low taper",
      detail: "Linked service · Haircut",
    },
  },
] as const;

function subscribeToAudience(notify: () => void) {
  window.addEventListener("hashchange", notify);
  window.addEventListener("popstate", notify);
  return () => {
    window.removeEventListener("hashchange", notify);
    window.removeEventListener("popstate", notify);
  };
}

function audienceFromHash() {
  return window.location.hash === `#${AUDIENCE_ANCHORS.professional}` ? 1 : 0;
}

function selectAudience(index: number) {
  const hash = `#${AUDIENCE_ANCHORS[AUDIENCES[index]!.id]}`;
  if (window.location.hash === hash) return;
  // Keep the toggle in view while sharing the same URL as the navbar links.
  window.history.replaceState(window.history.state, "", hash);
  window.dispatchEvent(new HashChangeEvent("hashchange"));
}

export function LandingAudiences({
  onJoin,
}: {
  onJoin: (role: AccountType) => void;
}) {
  const { signedIn, path } = useSignedIn();
  const active = useSyncExternalStore(
    subscribeToAudience,
    audienceFromHash,
    () => 0,
  );

  function moveTab(event: KeyboardEvent<HTMLButtonElement>) {
    const next =
      event.key === "Home"
        ? 0
        : event.key === "End"
          ? 1
          : event.key === "ArrowLeft" || event.key === "ArrowRight"
            ? 1 - active
            : undefined;
    if (next === undefined) return;
    event.preventDefault();
    selectAudience(next);
    document.getElementById(`audience-tab-${AUDIENCES[next]!.id}`)?.focus();
  }

  return (
    <section
      id="audiences"
      className={styles.section}
      data-world={AUDIENCES[active]!.world}
      aria-label="StyleUp for clients and professionals"
    >
      {Object.values(AUDIENCE_ANCHORS).map((id) => (
        <span key={id} id={id} className={styles.anchor} aria-hidden="true" />
      ))}
      <div className={`site-container ${styles.layout}`}>
        <div
          className={styles.toggle}
          role="tablist"
          aria-label="Who is StyleUp for?"
        >
          {AUDIENCES.map(({ id, label }, index) => (
            <button
              key={id}
              type="button"
              role="tab"
              id={`audience-tab-${id}`}
              aria-controls={`audience-panel-${id}`}
              aria-selected={index === active}
              tabIndex={index === active ? 0 : -1}
              onClick={() => selectAudience(index)}
              onKeyDown={moveTab}
            >
              {label}
            </button>
          ))}
        </div>
        {AUDIENCES.map(
          ({ id, role, title, benefits, planned, join, preview }, index) => (
            <div
              key={id}
              id={`audience-panel-${id}`}
              className={styles.panel}
              role="tabpanel"
              aria-labelledby={`audience-tab-${id}`}
              hidden={index !== active}
            >
              <h2 className={styles.title}>{title}</h2>
              <div className={styles.art}>
                <Image
                  className={styles.portrait}
                  src={LANDING_MEDIA.audiences[id].portrait}
                  alt=""
                  fill
                  unoptimized
                />
                <div className={styles.preview}>
                  <div className={styles.previewHeader}>
                    <span>{preview.app}</span>
                    <span className={styles.example}>Example</span>
                  </div>
                  <div className={styles.previewLook}>
                    <Image
                      src={LANDING_MEDIA.audiences[id].look}
                      alt=""
                      width={44}
                      height={44}
                      unoptimized
                    />
                    <div>
                      <strong>{preview.title}</strong>
                      <span>{preview.detail}</span>
                    </div>
                  </div>
                </div>
              </div>
              <div className={styles.details}>
                <ul className={styles.benefits} role="list">
                  {benefits.map(([benefit, description]) => (
                    <li key={benefit}>
                      <strong>{benefit}</strong> <span>{description}</span>
                    </li>
                  ))}
                </ul>
                <p className={styles.planned}>{planned}</p>
                {signedIn ? (
                  <ActionLink
                    variant="signature"
                    href={id === "client" ? "/explore" : path}
                  >
                    {id === "client"
                      ? "Explore professionals"
                      : "Open your GlowID"}
                  </ActionLink>
                ) : (
                  <ActionButton
                    variant="signature"
                    onClick={() => onJoin(role)}
                  >
                    {join}
                  </ActionButton>
                )}
              </div>
            </div>
          ),
        )}
      </div>
    </section>
  );
}
